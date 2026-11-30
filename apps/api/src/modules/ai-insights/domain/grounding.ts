import Decimal from 'decimal.js';

/**
 * Server-side grounding check (decision #51 rule 3): every money amount the model writes must be an
 * amount present in the household data. Amounts are compared by absolute value at 2 decimals, so
 * "$ 120.000,00", "ARS 120000", "120,000.00" and "-120000.00" all mean 120000.00. Percentages
 * (followed by "%", "percent", "pp" or "points") are not money and are governed by the prompt only.
 */

// A currency-marked amount: "$ 1.234,50", "-$1,234.50", "ARS 1234", "1.234,50 ARS".
const MARKED = /(?:(?:\$|\bARS)\s?-?\s?(\d[\d.,]*\d|\d))|(?:(\d[\d.,]*\d|\d)\s?ARS\b)/gi;
// An unmarked amount with exactly two decimals: "1234.50", "1.234,50", "120,000.00".
const PLAIN = /(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+[.,]\d{2}|\d+[.,]\d{2})(?![\d.,]*\d)(?!\s?(?:%|percent|pp\b|points?\b|percentage))/gi;

/** "1.234,50" / "1,234.50" / "1234" → Decimal; null when it isn't a number. */
export function parseAmount(raw: string): Decimal | null {
  const s = raw.replace(/\s/g, '');
  const lastSep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  let normalized: string;
  // The last separator is a decimal point only when 1–2 digits follow it; otherwise every
  // separator groups thousands ("$ 120.000" is one hundred twenty thousand).
  if (lastSep >= 0 && s.length - lastSep - 1 <= 2) {
    normalized = `${s.slice(0, lastSep).replace(/[.,]/g, '')}.${s.slice(lastSep + 1)}`;
  } else {
    normalized = s.replace(/[.,]/g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return new Decimal(normalized);
}

const key = (d: Decimal) => d.abs().toFixed(2);

/** Every money amount mentioned in a text, normalized to absolute 2-dp strings. */
export function moneyAmountsIn(text: string): string[] {
  const found: string[] = [];
  const marked = new Set<number>();
  for (const m of text.matchAll(MARKED)) {
    const amount = parseAmount(m[1] ?? m[2] ?? '');
    if (amount) found.push(key(amount));
    // Remember where marked amounts sit so PLAIN doesn't count them twice.
    for (let i = m.index ?? 0; i < (m.index ?? 0) + m[0].length; i++) marked.add(i);
  }
  for (const m of text.matchAll(PLAIN)) {
    if (marked.has(m.index ?? -1)) continue;
    const amount = parseAmount(m[1]);
    if (amount) found.push(key(amount));
  }
  return found;
}

/** Amounts in `text` that aren't in `allowed` (decimal strings from the context). Empty = grounded. */
export function ungroundedAmounts(text: string, allowed: readonly string[]): string[] {
  const known = new Set(allowed.map((a) => key(new Decimal(a))));
  known.add('0.00');
  return moneyAmountsIn(text).filter((a) => !known.has(a));
}
