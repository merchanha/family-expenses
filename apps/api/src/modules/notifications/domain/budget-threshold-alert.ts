import type Decimal from 'decimal.js';
import { BudgetStatus, type BudgetAlertThreshold } from '@tandem/shared';
import { budgetStatus, calculateEnvelope } from '../../budgets';
import { yearMonthKey } from './alert-keys';

/** `budget:{categoryId}:{YYYY-MM}:{threshold}` (decision #24). */
export const budgetAlertKey = (categoryId: string, year: number, month: number, threshold: BudgetAlertThreshold): string =>
  `budget:${categoryId}:${yearMonthKey(year, month)}:${threshold}`;

const NINETY = 90;

/**
 * Highest threshold reached by the ROUNDED 2-dp utilization, using the same band function as the
 * envelopes (decision #21): EXCEEDED ⇔ 100, APPROACHING ⇔ ≥ 80 (≥ 90 → 90). WITHIN → null.
 */
export function reachedBudgetThreshold(roundedUtilization: Decimal): BudgetAlertThreshold | null {
  const status = budgetStatus(roundedUtilization);
  if (status === BudgetStatus.EXCEEDED) return 100;
  if (status === BudgetStatus.APPROACHING) return roundedUtilization.gte(NINETY) ? 90 : 80;
  return null;
}

export interface BudgetAlertDecision {
  threshold: BudgetAlertThreshold;
  /** Rounded 2-dp utilization (what the envelope shows). */
  utilization: Decimal;
}

/**
 * Decision #24: create only the highest threshold reached, and only if no alert exists for that
 * threshold or a higher one this category-month. 70→105 → 100 only; 85 (80 sent) → 92 → 90;
 * after 100 nothing fires. `spent` is the whole-household month spend; `budget` > 0.
 */
export function budgetAlertToCreate(
  spent: Decimal,
  budget: Decimal,
  alreadySent: readonly BudgetAlertThreshold[],
): BudgetAlertDecision | null {
  const { utilization } = calculateEnvelope(spent, budget);
  if (utilization === null) return null;
  const threshold = reachedBudgetThreshold(utilization);
  if (threshold === null || alreadySent.some((sent) => sent >= threshold)) return null;
  return { threshold, utilization };
}
