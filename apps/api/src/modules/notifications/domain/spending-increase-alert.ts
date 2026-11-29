import Decimal from 'decimal.js';
import { variationPercent } from '../../financial-progress';
import { yearMonthKey } from './alert-keys';

/** Both conditions must hold: a relative AND an absolute increase (decision #25). */
export interface SpendingIncreaseRule {
  /** Minimum variation, compared on the half-up 2-dp value. */
  minPercent: Decimal;
  /** Minimum `current − previous`, in the household currency. */
  minIncrease: Decimal;
}

export const CATEGORY_SPENDING_INCREASE_RULE: SpendingIncreaseRule = {
  minPercent: new Decimal('25.00'),
  minIncrease: new Decimal('20000.00'),
};

export const TOTAL_SPENDING_INCREASE_RULE: SpendingIncreaseRule = {
  minPercent: new Decimal('15.00'),
  minIncrease: new Decimal('50000.00'),
};

export const spendingCategoryAlertKey = (categoryId: string, year: number, month: number): string =>
  `spending:${categoryId}:${yearMonthKey(year, month)}`;

export const spendingTotalAlertKey = (year: number, month: number): string => `spending:total:${yearMonthKey(year, month)}`;

/**
 * The rounded variation % when the increase is "significant" under `rule`, else null. Uses the
 * Financial Progress variation (null unless previous > 0), so the number matches `/progress`.
 * `current` / `previous` are expense sums over the #16 equivalent periods.
 */
export function spendingIncreaseToAlert(current: Decimal, previous: Decimal, rule: SpendingIncreaseRule): Decimal | null {
  const percent = variationPercent(current, previous);
  if (percent === null) return null;
  if (percent.lt(rule.minPercent) || current.minus(previous).lt(rule.minIncrease)) return null;
  return percent;
}
