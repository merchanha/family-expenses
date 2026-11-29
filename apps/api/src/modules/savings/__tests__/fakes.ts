import Decimal from 'decimal.js';
import type { SavingsGoalStatus } from '@tandem/shared';
import { deriveGoalStatus, sumContributions } from '../domain/goal-progress';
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

interface StoredGoal extends NewGoal {
  id: string;
  status: SavingsGoalStatus;
  currentAmount: string;
}
interface StoredContribution extends NewContribution {
  id: string;
  savingsGoalId: string;
}

let seq = 0;

/** Same contract as the Prisma repository: every write recomputes Σ and re-derives status. */
export class InMemorySavingsRepository extends SavingsRepository {
  readonly goals: StoredGoal[] = [];
  readonly contributions: StoredContribution[] = [];
  readonly members: { householdId: string; userId: string }[] = [];
  timezone = 'America/Argentina/Buenos_Aires';

  private goalOf(householdId: string, goalId: string) {
    return this.goals.find((g) => g.id === goalId && g.householdId === householdId);
  }
  private recompute(goal: StoredGoal, archived = goal.status === 'ARCHIVED') {
    const current = sumContributions(this.contributions.filter((c) => c.savingsGoalId === goal.id).map((c) => new Decimal(c.amount)));
    goal.currentAmount = current.toFixed(2);
    goal.status = deriveGoalStatus(current, new Decimal(goal.targetAmount), archived);
  }

  async findGoal(householdId: string, goalId: string): Promise<GoalState | null> {
    const g = this.goalOf(householdId, goalId);
    return g ? { id: g.id, name: g.name, status: g.status, targetAmount: g.targetAmount, currentAmount: g.currentAmount } : null;
  }
  async findContribution(householdId: string, goalId: string, contributionId: string): Promise<ContributionState | null> {
    if (!this.goalOf(householdId, goalId)) return null;
    const c = this.contributions.find((x) => x.id === contributionId && x.savingsGoalId === goalId);
    return c ? { id: c.id, savingsGoalId: c.savingsGoalId, amount: c.amount, contributionDate: c.contributionDate, userId: c.userId } : null;
  }
  async isMember(householdId: string, userId: string) {
    return this.members.some((m) => m.householdId === householdId && m.userId === userId);
  }
  async householdSettings() {
    return { timezone: this.timezone, currency: 'ARS' };
  }
  async createGoal(goal: NewGoal) {
    const id = `g_${++seq}`;
    this.goals.push({ ...goal, targetAmount: new Decimal(goal.targetAmount).toFixed(2), id, status: 'ACTIVE', currentAmount: '0.00' });
    return id;
  }
  async updateGoal(householdId: string, goalId: string, patch: GoalPatch) {
    const g = this.goalOf(householdId, goalId);
    if (!g) return false;
    Object.assign(g, patch);
    if (patch.targetAmount !== undefined) g.targetAmount = new Decimal(patch.targetAmount).toFixed(2);
    this.recompute(g);
    return true;
  }
  async setArchived(householdId: string, goalId: string, archived: boolean) {
    const g = this.goalOf(householdId, goalId);
    if (!g) return false;
    this.recompute(g, archived);
    return true;
  }
  async deleteGoal(householdId: string, goalId: string): Promise<DeleteGoalResult> {
    const g = this.goalOf(householdId, goalId);
    if (!g) return 'NOT_FOUND';
    if (this.contributions.some((c) => c.savingsGoalId === goalId)) return 'HAS_CONTRIBUTIONS';
    this.goals.splice(this.goals.indexOf(g), 1);
    return 'DELETED';
  }
  private write(householdId: string, goalId: string, work: (g: StoredGoal) => boolean) {
    const g = this.goalOf(householdId, goalId);
    if (!g) return false;
    if (g.status === 'ARCHIVED') throw new SavingsGoalArchivedError();
    if (!work(g)) return false;
    this.recompute(g);
    return true;
  }
  async createContribution(householdId: string, goalId: string, c: NewContribution) {
    return this.write(householdId, goalId, () => {
      this.contributions.push({ ...c, id: `c_${++seq}`, savingsGoalId: goalId });
      return true;
    });
  }
  async updateContribution(householdId: string, goalId: string, contributionId: string, patch: ContributionPatch) {
    return this.write(householdId, goalId, () => {
      const c = this.contributions.find((x) => x.id === contributionId && x.savingsGoalId === goalId);
      if (!c) return false;
      Object.assign(c, patch);
      return true;
    });
  }
  async deleteContribution(householdId: string, goalId: string, contributionId: string) {
    return this.write(householdId, goalId, () => {
      const i = this.contributions.findIndex((x) => x.id === contributionId && x.savingsGoalId === goalId);
      if (i < 0) return false;
      this.contributions.splice(i, 1);
      return true;
    });
  }
}
