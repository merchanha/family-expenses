import type { BudgetAlertThreshold, GoalMilestone, SpendingIncreaseScope } from '@tandem/shared';

/**
 * Server-rendered alert text, stored as a snapshot (decision #29). English words, es-AR money and
 * percent formatting. Numbers are formatted straight from decimal strings (Intl accepts strings and
 * keeps their precision), so no float math is involved.
 */
export interface NotificationCopy {
  title: string;
  description: string;
}

export interface DateRange {
  from: string;
  to: string;
}

const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Intl.NumberFormat#format takes decimal strings natively (ES2023); TS's ES2021 lib only types numbers. */
type FormatsStrings = { format(value: string): string };
const asStringFormatter = (f: Intl.NumberFormat): FormatsStrings => f as unknown as FormatsStrings;

/** "$ 85.000,00" for ARS (es-AR uses a non-breaking space after the symbol). */
export function formatAlertMoney(amount: string, currency: string): string {
  return asStringFormatter(
    new Intl.NumberFormat('es-AR', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  ).format(amount);
}

/** "85,00%" from "85.00". */
export function formatAlertPercent(value: string): string {
  return `${asStringFormatter(new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })).format(value)}%`;
}

/** "November 2026". */
export const formatMonthYear = (year: number, month: number): string => `${MONTHS_LONG[month - 1]} ${year}`;

const monthOf = (date: string) => MONTHS_SHORT[parseInt(date.slice(5, 7), 10) - 1];
const dayOf = (date: string) => parseInt(date.slice(8, 10), 10);

/** "Nov 1–21", "Nov 1" for a single day, "Oct 30–Nov 2" across months. */
export function formatDayRange({ from, to }: DateRange): string {
  if (from === to) return `${monthOf(from)} ${dayOf(from)}`;
  if (from.slice(0, 7) === to.slice(0, 7)) return `${monthOf(from)} ${dayOf(from)}–${dayOf(to)}`;
  return `${monthOf(from)} ${dayOf(from)}–${monthOf(to)} ${dayOf(to)}`;
}

export interface BudgetAlertCopyInput {
  categoryName: string;
  threshold: BudgetAlertThreshold;
  year: number;
  month: number;
  /** Decimal strings. */
  spent: string;
  budget: string;
  utilization: string;
  currency: string;
}

export function budgetAlertCopy(input: BudgetAlertCopyInput): NotificationCopy {
  const title =
    input.threshold === 100
      ? `${input.categoryName} has reached its budget`
      : `${input.categoryName} is at ${input.threshold}% of its budget`;
  const description =
    `${formatAlertMoney(input.spent, input.currency)} of ${formatAlertMoney(input.budget, input.currency)} spent in ` +
    `${formatMonthYear(input.year, input.month)} (${formatAlertPercent(input.utilization)}).`;
  return { title, description };
}

export interface SpendingAlertCopyInput {
  scope: SpendingIncreaseScope;
  /** Required for CATEGORY. */
  categoryName: string | null;
  variancePercent: string;
  current: string;
  previous: string;
  currentPeriod: DateRange;
  previousPeriod: DateRange;
  currency: string;
}

/** Never mentions budgets or "exceeded" (BUSINESS_RULES §6.6–6.7). */
export function spendingAlertCopy(input: SpendingAlertCopyInput): NotificationCopy {
  const subject = input.scope === 'TOTAL' ? 'Household spending' : `${input.categoryName ?? 'Category'} spending`;
  return {
    title: `${subject} is up ${formatAlertPercent(input.variancePercent)} vs last month`,
    description:
      `${formatAlertMoney(input.current, input.currency)} on ${formatDayRange(input.currentPeriod)} vs ` +
      `${formatAlertMoney(input.previous, input.currency)} on ${formatDayRange(input.previousPeriod)}.`,
  };
}

export interface GoalMilestoneCopyInput {
  goalName: string;
  milestone: GoalMilestone;
  /** Decimal strings. */
  currentAmount: string;
  targetAmount: string;
  progressPercent: string;
  currency: string;
}

/** Decision #40. */
export function goalMilestoneCopy(input: GoalMilestoneCopyInput): NotificationCopy {
  return {
    title: input.milestone === 100 ? `${input.goalName} reached its target` : `${input.goalName} is ${input.milestone}% funded`,
    description:
      `${formatAlertMoney(input.currentAmount, input.currency)} of ${formatAlertMoney(input.targetAmount, input.currency)} ` +
      `saved (${formatAlertPercent(input.progressPercent)}).`,
  };
}
