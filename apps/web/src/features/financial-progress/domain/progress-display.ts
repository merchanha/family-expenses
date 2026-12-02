import type { CategoryComparison, DateRange } from '@tandem/shared';
import { i18n } from '@/lib/i18n';
import { dayRangeLabel } from '@/lib/month';

/**
 * Financial Progress display rules (decision #16). Signs and labels only: every change, variance
 * and percentage is the API's.
 */

export type Direction = 'up' | 'down' | 'flat';

/** Direction of an API signed decimal string ("-60.00" → down, "0.00" → flat). */
export function directionOf(value: string): Direction {
  const v = value.trim();
  if (/^-?0+(?:\.0+)?$/.test(v)) return 'flat';
  return v.startsWith('-') ? 'down' : 'up';
}

/** "-60.00" → "60.00" (string-only). */
export function unsigned(value: string): string {
  return value.trim().replace(/^[-+]/, '');
}

/**
 * Whether a change is good news, for color. More income or buffer is good; more spending is not.
 * A spending increase is NOT a budget overrun; it's labelled "up"/"down", never "exceeded".
 */
export function changeTone(direction: Direction, higherIsBetter: boolean): 'positive' | 'negative' | 'neutral' {
  if (direction === 'flat') return 'neutral';
  return (direction === 'up') === higherIsBetter ? 'positive' : 'negative';
}

/** "1–21 nov" / "Nov 1–21" for a range inside one month; "30 oct – 2 nov" / "Oct 30 – Nov 2" otherwise. */
export function rangeLabel(range: DateRange): string {
  return dayRangeLabel(range);
}

/** "1–21 nov vs. 1–21 oct" / "Nov 1–21 vs Oct 1–21". */
export function comparisonLabel(current: DateRange, previous: DateRange): string {
  return i18n.t('progress:range.comparison', { current: rangeLabel(current), previous: rangeLabel(previous) });
}

export type VarianceFilter = 'ALL' | 'INCREASES' | 'DECREASES';

/** Client-side chip filter on the API's variance sign (decision #16). */
export function filterCategories(rows: CategoryComparison[], filter: VarianceFilter): CategoryComparison[] {
  if (filter === 'ALL') return rows;
  const want: Direction = filter === 'INCREASES' ? 'up' : 'down';
  return rows.filter((r) => directionOf(r.varianceAmount) === want);
}
