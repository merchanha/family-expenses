import type { Locale } from '@tandem/shared';
import type { FinanceContext, MoneyChange } from './finance-context';

/**
 * Locale formats for the figures the Co-pilot reads and writes (P7, decision #64; closes FOR-114).
 * Formatting only: values come from decimal strings and no money math happens here.
 *   ES (es-AR): "$ 1.234,50", "82,50 %", "-6,47 pp"
 *   EN (en-US): "ARS 1,234.50", "82.50%", "-6.47 pp"
 */
const INTL_LOCALE: Record<Locale, string> = { ES: 'es-AR', EN: 'en-US' };

/** Intl.NumberFormat#format takes decimal strings natively (ES2023); TS's ES2021 lib only types numbers. */
type FormatsStrings = { format(value: string): string };
const asStringFormatter = (f: Intl.NumberFormat): FormatsStrings => f as unknown as FormatsStrings;

const twoDecimals = (locale: Locale) =>
  asStringFormatter(new Intl.NumberFormat(INTL_LOCALE[locale], { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export function formatMoney(amount: string, currency: string, locale: Locale): string {
  return asStringFormatter(
    new Intl.NumberFormat(INTL_LOCALE[locale], { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  ).format(amount);
}

/** es-AR puts a (non-breaking) space before "%", en-US doesn't. */
export function formatPercent(value: string, locale: Locale): string {
  const n = twoDecimals(locale).format(value);
  return locale === 'ES' ? `${n} %` : `${n}%`;
}

/** Percentage points (savings-rate change). */
export const formatPoints = (value: string, locale: Locale): string => `${twoDecimals(locale).format(value)} pp`;

/**
 * The context as the model reads it: every money amount and percentage already formatted for the
 * reader's language, so the model copies figures instead of reformatting them. Grounding still runs
 * on the raw context (`moneyFiguresOf`).
 */
export function localizeFigures(context: FinanceContext, locale: Locale): FinanceContext {
  const money = (v: string) => formatMoney(v, context.currency, locale);
  const moneyOrNull = (v: string | null) => (v === null ? null : money(v));
  const pct = (v: string | null) => (v === null ? null : formatPercent(v, locale));
  const change = (m: MoneyChange): MoneyChange => ({
    current: money(m.current),
    previous: money(m.previous),
    changeAmount: money(m.changeAmount),
    changePercent: pct(m.changePercent),
  });
  const t = context.totals;
  const c = context.comparison;
  return {
    ...context,
    totals: {
      ...t,
      income: money(t.income),
      expenses: money(t.expenses),
      netCashFlowBuffer: money(t.netCashFlowBuffer),
      savingsRatePercent: pct(t.savingsRatePercent),
      savingsContributions: money(t.savingsContributions),
      availableBalance: money(t.availableBalance),
    },
    expenseCategories: context.expenseCategories.map((e) => ({
      ...e,
      spent: money(e.spent),
      budget: moneyOrNull(e.budget),
      remaining: moneyOrNull(e.remaining),
      utilizationPercent: pct(e.utilizationPercent),
    })),
    comparison: {
      ...c,
      totalSpending: change(c.totalSpending),
      income: change(c.income),
      netCashFlowBuffer: change(c.netCashFlowBuffer),
      savingsRatePercent: {
        current: pct(c.savingsRatePercent.current),
        previous: pct(c.savingsRatePercent.previous),
        changePoints: c.savingsRatePercent.changePoints === null ? null : formatPoints(c.savingsRatePercent.changePoints, locale),
      },
      categories: c.categories.map((x) => ({
        ...x,
        current: money(x.current),
        previous: money(x.previous),
        changeAmount: money(x.changeAmount),
        changePercent: pct(x.changePercent),
      })),
    },
    savingsGoals: context.savingsGoals.map((g) => ({
      ...g,
      target: money(g.target),
      saved: money(g.saved),
      remaining: money(g.remaining),
      progressPercent: formatPercent(g.progressPercent, locale),
    })),
    recentTransactions: {
      ...context.recentTransactions,
      items: context.recentTransactions.items.map((i) => ({ ...i, amount: money(i.amount) })),
    },
  };
}
