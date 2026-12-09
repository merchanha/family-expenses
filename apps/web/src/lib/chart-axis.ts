import { formatMoneyCompact } from '@/lib/money';

/** Approximate advance of one character of a 12px Inter axis label, rounded up. */
const CHAR_PX = 7;
/** Room between the label's right edge and the plot (tick offset) plus one spare character for "nice" ticks (2.5M → 2.6M, 9.5M → 10M). */
const PADDING_PX = 14;
const MIN_PX = 48;
const MAX_PX = 104;

/**
 * Y-axis width (px) that fits the compact money labels of a chart, in the active language.
 * en-US labels carry the currency code ("ARS 2.6M") and need more room than es-AR ("$ 2,6 M"),
 * so a fixed width clipped them (FOR-140). Layout only: values are the API's decimal strings.
 */
export function moneyAxisWidth(amounts: string[], currency: string): number {
  let largest = '0';
  let largestAbs = 0;
  let hasNegative = false;
  for (const amount of amounts) {
    const value = Number.parseFloat(amount);
    if (!Number.isFinite(value)) continue;
    if (value < 0) hasNegative = true;
    if (Math.abs(value) > largestAbs) {
      largestAbs = Math.abs(value);
      largest = amount.trim().replace(/^-/, '');
    }
  }
  const label = formatMoneyCompact(largest, { currency });
  const chars = label.length + (hasNegative ? 1 : 0);
  return Math.min(MAX_PX, Math.max(MIN_PX, chars * CHAR_PX + PADDING_PX));
}
