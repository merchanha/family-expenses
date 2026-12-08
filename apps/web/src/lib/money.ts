import { DEFAULT_CURRENCY, MONEY_REGEX } from '@tandem/shared';
import { currentLocaleTag, i18n } from '@/lib/i18n/i18n';

const SIGNED_DECIMAL = /^-?\d+(?:\.\d+)?$/;

/**
 * Format a money amount that travels as a decimal STRING ("1234.50").
 * No float arithmetic: the string is handed to Intl.NumberFormat as-is
 * (ES2023 `format(string)` keeps full decimal precision).
 * Currency defaults to ARS; the locale follows the active language (es-AR "$ 1.234,50",
 * en-US "ARS 1,234.50" — PO #64).
 */
export function formatMoney(
  amount: string,
  { currency = DEFAULT_CURRENCY, locale = currentLocaleTag() }: { currency?: string; locale?: string } = {},
): string {
  const value = amount.trim();
  if (!SIGNED_DECIMAL.test(value)) {
    throw new Error(`formatMoney expects a decimal string, got "${amount}"`);
  }
  const fmt = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  // Intl.NumberFormat.format accepts decimal strings natively (exact, no Number cast).
  return fmt.format(value as unknown as number);
}

/** True when `value` is a valid non-negative wire money string. */
export const isMoneyString = (value: string) => MONEY_REGEX.test(value);

/**
 * Normalise what a person types into a money input into a wire decimal string,
 * WITHOUT converting to a number (apps/web/CLAUDE.md §10). In Spanish (default, PO #64):
 *   "1.234,50" → "1234.50", "128,5" → "128.5", "$ 1.234" → "1234"
 * A dot is still read as the decimal separator when it can't be a thousands
 * separator ("128.50" → "128.50"). In English (en-US) a comma only separates thousands:
 *   "1,234.50" → "1234.50". The result is validated by the shared schema;
 * anything unparseable is returned trimmed so validation can reject it.
 */
export function normalizeMoneyInput(raw: string, locale: string = currentLocaleTag()): string {
  const value = raw.replace(/[\s $]|ARS/g, '');
  if (!value) return '';
  if (!locale.startsWith('es')) {
    // en-US: "1,234.50" — commas only in groups of three before the decimal point.
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) return value.replace(/,/g, '');
    return value;
  }
  if (value.includes(',')) {
    // Comma = decimal separator; dots are thousands separators.
    const [int = '', ...rest] = value.split(',');
    if (rest.length !== 1) return value;
    return `${int.replace(/\./g, '')}.${rest[0]}`;
  }
  const dots = value.split('.').length - 1;
  if (dots > 1) return value.replace(/\./g, ''); // "1.234.567"
  if (dots === 1 && /^\d{1,3}\.\d{3}$/.test(value)) return value.replace('.', ''); // "1.234"
  return value;
}

/**
 * Pre-fill a money input from a wire decimal string ("4400369.82") in the way the person types it
 * in the active language (PO #64/#76): es → "4400369,82" (the decimal keypad on an ES phone types a
 * comma), en → "4400369.82". No thousands separators. String-only, round-trips through
 * `normalizeMoneyInput`; anything that isn't a wire decimal is returned unchanged.
 */
export function toMoneyInput(amount: string, locale: string = currentLocaleTag()): string {
  if (!SIGNED_DECIMAL.test(amount) || !locale.startsWith('es')) return amount;
  return amount.replace('.', ',');
}

/**
 * Format an API percentage string ("82.50", "-12.3") as "82,50 %" (es-AR) or "82.50%" (en-US).
 * `null` means "not available" (zero denominator) — never shown as 0%, NaN or Infinity.
 */
export function formatPercent(value: string | null, { locale = currentLocaleTag() }: { locale?: string } = {}): string {
  if (value === null) return i18n.t('common:notAvailable', { lng: locale.startsWith('es') ? 'es' : 'en' });
  const v = value.trim();
  if (!SIGNED_DECIMAL.test(v)) throw new Error(`formatPercent expects a decimal string, got "${value}"`);
  const fmt = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${fmt.format(v as unknown as number)}${percentSuffix(locale)}`;
}

/** "%" after a formatted number: "82,50 %" in Spanish, "82.50%" in English (PO #64). */
export function percentSuffix(locale: string = currentLocaleTag()): string {
  return locale.startsWith('es') ? ' %' : '%';
}

/**
 * Short money label for chart axes ("$ 1,2 M", "$ 350 mil"). Display only; tooltips and lists
 * use the full `formatMoney`.
 */
export function formatMoneyCompact(
  amount: string,
  { currency = DEFAULT_CURRENCY, locale = currentLocaleTag() }: { currency?: string; locale?: string } = {},
): string {
  const value = amount.trim();
  if (!SIGNED_DECIMAL.test(value)) throw new Error(`formatMoneyCompact expects a decimal string, got "${amount}"`);
  const fmt = new Intl.NumberFormat(locale, { style: 'currency', currency, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 });
  if (!locale.startsWith('es')) return fmt.format(value as unknown as number);
  // PO #65: in es-AR, exactly one non-breaking space after "$" for every value ("$ 0", "$ 150 k",
  // "-$ 2 k"), like formatMoney. The browser's compact suffix and decimals are kept as they are.
  let out = '';
  let afterCurrency = false;
  for (const part of fmt.formatToParts(value as unknown as number)) {
    if (afterCurrency && part.type === 'literal' && part.value.trim() === '') continue;
    out += part.value;
    afterCurrency = part.type === 'currency';
    if (afterCurrency) out += '\u00a0';
  }
  return out;
}
