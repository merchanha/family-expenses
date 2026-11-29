import type { Prisma, SavingsGoal as SavingsGoalRow } from '@prisma/client';
import Decimal from 'decimal.js';
import type { PartnerSlot, SavingsContribution, SavingsGoal } from '@tandem/shared';
import { dateToDateOnly } from '../../../common/period';
import { calculateGoalFigures } from '../domain/goal-progress';

/** Lifetime contribution sums for one goal by the contributor's partner slot. */
export interface GoalContributionStats {
  byPartner: Record<PartnerSlot, Decimal>;
  count: number;
}

export const emptyStats = (): GoalContributionStats => ({
  byPartner: { PARTNER_1: new Decimal(0), PARTNER_2: new Decimal(0) },
  count: 0,
});

export const toDecimalJs = (value: Prisma.Decimal): Decimal => new Decimal(value.toString());

export function toGoalResponse(row: SavingsGoalRow, stats: GoalContributionStats): SavingsGoal {
  const current = toDecimalJs(row.currentAmount);
  const target = toDecimalJs(row.targetAmount);
  const figures = calculateGoalFigures(current, target);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    targetAmount: target.toFixed(2),
    currentAmount: current.toFixed(2),
    remainingAmount: figures.remaining.toFixed(2),
    progressPercent: figures.progressPercent.toFixed(2),
    status: row.status,
    currency: row.currency,
    targetDate: row.targetDate ? dateToDateOnly(row.targetDate) : null,
    splitPartner1Percent: row.splitPartner1Percent,
    contributedByPartner: { PARTNER_1: stats.byPartner.PARTNER_1.toFixed(2), PARTNER_2: stats.byPartner.PARTNER_2.toFixed(2) },
    contributionCount: stats.count,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const contributionInclude = (householdId: string) =>
  ({
    user: {
      select: { id: true, name: true, memberships: { where: { householdId }, select: { partnerSlot: true, displayName: true } } },
    },
  }) satisfies Prisma.SavingsContributionInclude;

export type ContributionRow = Prisma.SavingsContributionGetPayload<{ include: ReturnType<typeof contributionInclude> }>;

export function toContributionResponse(row: ContributionRow): SavingsContribution {
  const m = row.user.memberships[0];
  return {
    id: row.id,
    amount: row.amount.toFixed(2),
    contributionDate: dateToDateOnly(row.contributionDate),
    notes: row.notes,
    contributor: { id: row.user.id, displayName: m?.displayName ?? row.user.name, partnerSlot: m?.partnerSlot ?? null },
    createdAt: row.createdAt.toISOString(),
  };
}
