import Decimal from 'decimal.js';

/**
 * Server-side grounding check (decision #51 rule 3): every money amount the model writes must be an
 * amount present in the household data. Amounts are compared by absolute value at 2 decimals, so
 * "$ 120.000,00", "ARS 120,000.00", "120000" and "-120000.00" all mean 120000.00. Percentages
 * (followed by "%", "percent", "por ciento", "pp" or "points"/"puntos") are not money and are governed
 * by the prompt only.
 *
 * P7 (FOR-119): amounts are read with two STRICT grammars, es-AR and en-US, that can't overlap, so
 * nothing is ambiguous whatever the reader's language: "1.234" is always 1234 (es grouping; en would
 * need 1–2 decimals), "1,23" is always 1.23, "1,234" is always 1234. A currency-marked or 2-decimal
 * amount that fits neither grammar can't be verified, so it counts as ungrounded.
 */

// A currency-marked amount: "$ 1.234,50", "-$1,234.50", "ARS 1234", "1.234,50 ARS".
const MARKED = /(?:(?:\$|\bARS)\s?-?\s?(\d[\d.,]*\d|\d))|(?:(\d[\d.,]*\d|\d)\s?ARS\b)/gi;
// An unmarked amount with exactly two decimals: "1234.50", "1.234,50", "120,000.00". Not a percentage.
const PLAIN =
  /(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+[.,]\d{2}|\d+[.,]\d{2})(?![\d.,]*\d)(?!\s?(?:%|percent|pp\b|p\.\s?p\.|points?\b|percentage|por\s?ciento|puntos?\b))/gi;

// es-AR: "." groups thousands, "," is the decimal comma. en-US: the reverse. Plain integers fit both
// (with the same value); nothing else does.
const ES_AMOUNT = /^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;
const EN_AMOUNT = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;

function parseWith(grammar: RegExp, groupSep: string, s: string): Decimal | null {
  const m = grammar.exec(s);
  if (!m) return null;
  const decimals = m[1];
  const int = (decimals === undefined ? s : s.slice(0, s.length - decimals.length - 1)).split(groupSep).join('');
  return new Decimal(decimals === undefined ? int : `${int}.${decimals}`);
}

/** "1.234,50" / "1,234.50" / "1234" → Decimal; null when it fits neither the es-AR nor the en-US grammar. */
export function parseAmount(raw: string): Decimal | null {
  const s = raw.replace(/\s/g, '');
  return parseWith(ES_AMOUNT, '.', s) ?? parseWith(EN_AMOUNT, ',', s);
}

const key = (d: Decimal) => d.abs().toFixed(2);

/** Every money amount mentioned in a text, normalized to absolute 2-dp strings ("?raw" when unreadable). */
export function moneyAmountsIn(text: string): string[] {
  const found: string[] = [];
  const marked = new Set<number>();
  for (const m of text.matchAll(MARKED)) {
    const raw = m[1] ?? m[2] ?? '';
    const amount = parseAmount(raw);
    found.push(amount ? key(amount) : `?${raw}`);
    // Remember where marked amounts sit so PLAIN doesn't count them twice.
    for (let i = m.index ?? 0; i < (m.index ?? 0) + m[0].length; i++) marked.add(i);
  }
  for (const m of text.matchAll(PLAIN)) {
    if (marked.has(m.index ?? -1)) continue;
    const amount = parseAmount(m[1]);
    found.push(amount ? key(amount) : `?${m[1]}`);
  }
  return found;
}

/** Amounts in `text` that aren't in `allowed` (decimal strings from the context). Empty = grounded. */
export function ungroundedAmounts(text: string, allowed: readonly string[]): string[] {
  const known = new Set(allowed.map((a) => key(new Decimal(a))));
  known.add('0.00');
  return moneyAmountsIn(text).filter((a) => !known.has(a));
}
