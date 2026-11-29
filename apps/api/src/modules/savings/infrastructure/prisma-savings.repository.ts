import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { toDecimal } from '../../../common/money';
import { dateOnlyToDate, dateToDateOnly } from '../../../common/period';
import { PrismaService } from '../../../prisma/prisma.service';
import { deriveGoalStatus } from '../domain/goal-progress';
import type {
  ContributionPatch,
  ContributionState,
  DeleteGoalResult,
  GoalPatch,
  GoalState,
  NewContribution,
  NewGoal,
} from '../domain/savings-goal';
import { SavingsGoalArchivedError } from '../domain/savings.errors';
import { SavingsRepository } from '../domain/savings.repository';

type Tx = Prisma.TransactionClient;
type LockedGoal = { status: 'ACTIVE' | 'COMPLETED' | 'ARCHIVED' };

@Injectable()
export class PrismaSavingsRepository extends SavingsRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findGoal(householdId: string, goalId: string): Promise<GoalState | null> {
    const row = await this.prisma.savingsGoal.findFirst({
      where: { id: goalId, householdId },
      select: { id: true, name: true, status: true, targetAmount: true, currentAmount: true },
    });
    return row ? { ...row, targetAmount: row.targetAmount.toFixed(2), currentAmount: row.currentAmount.toFixed(2) } : null;
  }

  async findContribution(householdId: string, goalId: string, contributionId: string): Promise<ContributionState | null> {
    const row = await this.prisma.savingsContribution.findFirst({
      where: { id: contributionId, savingsGoalId: goalId, savingsGoal: { householdId } },
      select: { id: true, savingsGoalId: true, amount: true, contributionDate: true, userId: true },
    });
    return row ? { ...row, amount: row.amount.toFixed(2), contributionDate: dateToDateOnly(row.contributionDate) } : null;
  }

  async isMember(householdId: string, userId: string): Promise<boolean> {
    const m = await this.prisma.householdMember.findUnique({
      where: { householdId_userId: { householdId, userId } },
      select: { id: true },
    });
    return m !== null;
  }

  async householdSettings(householdId: string): Promise<{ timezone: string; currency: string }> {
    const h = await this.prisma.household.findUniqueOrThrow({
      where: { id: householdId },
      select: { timezone: true, defaultCurrency: true },
    });
    return { timezone: h.timezone, currency: h.defaultCurrency };
  }

  async createGoal(g: NewGoal): Promise<string> {
    const row = await this.prisma.savingsGoal.create({
      data: {
        ...g,
        targetAmount: toDecimal(g.targetAmount),
        targetDate: g.targetDate === null ? null : dateOnlyToDate(g.targetDate),
      },
      select: { id: true },
    });
    return row.id;
  }

  updateGoal(householdId: string, goalId: string, patch: GoalPatch): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.lockGoal(tx, householdId, goalId))) return false;
      const { targetAmount, targetDate, ...rest } = patch;
      await tx.savingsGoal.update({
        where: { id: goalId },
        data: {
          ...rest,
          ...(targetAmount !== undefined ? { targetAmount: toDecimal(targetAmount) } : {}),
          ...(targetDate !== undefined ? { targetDate: targetDate === null ? null : dateOnlyToDate(targetDate) } : {}),
        },
      });
      await this.recompute(tx, goalId);
      return true;
    });
  }

  setArchived(householdId: string, goalId: string, archived: boolean): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.lockGoal(tx, householdId, goalId))) return false;
      await this.recompute(tx, goalId, archived);
      return true;
    });
  }

  async deleteGoal(householdId: string, goalId: string): Promise<DeleteGoalResult> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.lockGoal(tx, householdId, goalId))) return 'NOT_FOUND';
      if ((await tx.savingsContribution.count({ where: { savingsGoalId: goalId } })) > 0) return 'HAS_CONTRIBUTIONS';
      await tx.savingsGoal.delete({ where: { id: goalId } });
      return 'DELETED';
    });
  }

  createContribution(householdId: string, goalId: string, c: NewContribution): Promise<boolean> {
    return this.writeContribution(householdId, goalId, async (tx) => {
      await tx.savingsContribution.create({
        data: {
          savingsGoalId: goalId,
          userId: c.userId,
          amount: toDecimal(c.amount),
          contributionDate: dateOnlyToDate(c.contributionDate),
          notes: c.notes,
        },
      });
      return true;
    });
  }

  updateContribution(householdId: string, goalId: string, contributionId: string, patch: ContributionPatch): Promise<boolean> {
    return this.writeContribution(householdId, goalId, async (tx) => {
      const { amount, contributionDate, ...rest } = patch;
      const { count } = await tx.savingsContribution.updateMany({
        where: { id: contributionId, savingsGoalId: goalId },
        data: {
          ...rest,
          ...(amount !== undefined ? { amount: toDecimal(amount) } : {}),
          ...(contributionDate !== undefined ? { contributionDate: dateOnlyToDate(contributionDate) } : {}),
        },
      });
      return count > 0;
    });
  }

  deleteContribution(householdId: string, goalId: string, contributionId: string): Promise<boolean> {
    return this.writeContribution(householdId, goalId, async (tx) => {
      const { count } = await tx.savingsContribution.deleteMany({ where: { id: contributionId, savingsGoalId: goalId } });
      return count > 0;
    });
  }

  /**
   * Lock → archived guard → write → recompute, all in one DB transaction. The row lock serialises
   * concurrent writes on the same goal so Σ always sees every committed contribution.
   */
  private writeContribution(householdId: string, goalId: string, write: (tx: Tx) => Promise<boolean>): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const goal = await this.lockGoal(tx, householdId, goalId);
      if (!goal) return false;
      if (goal.status === 'ARCHIVED') throw new SavingsGoalArchivedError();
      if (!(await write(tx))) return false;
      await this.recompute(tx, goalId);
      return true;
    });
  }

  /** SELECT … FOR UPDATE on this household's goal; null when it isn't one. */
  private async lockGoal(tx: Tx, householdId: string, goalId: string): Promise<LockedGoal | null> {
    const rows = await tx.$queryRaw<LockedGoal[]>(
      Prisma.sql`SELECT "status"::text AS "status" FROM "SavingsGoal" WHERE "id" = ${goalId} AND "householdId" = ${householdId} FOR UPDATE`,
    );
    return rows[0] ?? null;
  }

  /**
   * currentAmount = Σ contributions (SQL SUM, Decimal) and status re-derived (#33). `archived`
   * overrides the stored archived flag (archive / unarchive); otherwise it is kept.
   */
  private async recompute(tx: Tx, goalId: string, archived?: boolean): Promise<void> {
    const goal = await tx.savingsGoal.findUniqueOrThrow({ where: { id: goalId }, select: { status: true, targetAmount: true } });
    const sum = await tx.savingsContribution.aggregate({ where: { savingsGoalId: goalId }, _sum: { amount: true } });
    const current = sum._sum.amount ?? new Prisma.Decimal(0);
    const status = deriveGoalStatus(current, goal.targetAmount, archived ?? goal.status === 'ARCHIVED');
    await tx.savingsGoal.update({ where: { id: goalId }, data: { currentAmount: current, status } });
  }
}
