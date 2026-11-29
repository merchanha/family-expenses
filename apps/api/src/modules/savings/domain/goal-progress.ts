import Decimal from 'decimal.js';
import { SavingsGoalStatus } from '@tandem/shared';
import { roundPercent } from '../../../common/percent';

export interface GoalFigures {
  /** max(0, target − current). */
  remaining: Decimal;
  /** current / target × 100, half-up 2 dp; may exceed 100 (BUSINESS_RULES §5 rule 10, #36). */
  progressPercent: Decimal;
}

const ZERO = new Decimal(0);

/** Target is always > 0 (validated on input, #32), so progress is never undefined. */
export function calculateGoalFigures(current: Decimal, target: Decimal): GoalFigures {
  if (target.lte(0)) throw new RangeError('Savings goal target must be greater than zero');
  return {
    remaining: Decimal.max(ZERO, target.minus(current)),
    progressPercent: roundPercent(current.div(target).times(100)),
  };
}

/**
 * Decision #33: ARCHIVED is manual and sticky; otherwise COMPLETED when saved ≥ target, else ACTIVE
 * (so lowering the saved amount or raising the target reverts a completed goal).
 */
export function deriveGoalStatus(current: Decimal, target: Decimal, archived: boolean): SavingsGoalStatus {
  if (archived) return SavingsGoalStatus.ARCHIVED;
  return current.gte(target) ? SavingsGoalStatus.COMPLETED : SavingsGoalStatus.ACTIVE;
}

/** Σ of contribution amounts (the recompute rule of #35; never incremental). */
export const sumContributions = (amounts: readonly Decimal[]): Decimal => amounts.reduce((s, a) => s.plus(a), ZERO);

/** A contribution records money already set aside: its date can't be after today (household tz, #35). */
export const isFutureContributionDate = (contributionDate: string, today: string): boolean => contributionDate > today;
