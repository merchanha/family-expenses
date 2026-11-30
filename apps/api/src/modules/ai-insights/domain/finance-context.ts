import type { BudgetStatus, SavingsGoalStatus, TransactionType } from '@tandem/shared';

/**
 * The household data the Co-pilot may see for one month (decision #47). Every money value and
 * percentage is a decimal string exactly as the existing API modules computed it; the AI module adds
 * no financial math. There are deliberately no ids, emails or tokens anywhere in this shape.
 */
export interface FinanceContext {
  currency: string;
  period: { year: number; month: number; from: string; to: string };
  partners: { slot: PartnerLabel; name: string }[];
  totals: {
    income: string;
    expenses: string;
    netCashFlowBuffer: string;
    /** null = not available (income 0). */
    savingsRatePercent: string | null;
    savingsContributions: string;
    availableBalance: string;
    transactionCount: number;
  };
  /** Expense categories with spend or a budget this month, highest spend first. */
  expenseCategories: {
    name: string;
    spent: string;
    budget: string | null;
    remaining: string | null;
    utilizationPercent: string | null;
    status: BudgetStatus | null;
  }[];
  /** Equivalent periods (days 1..N vs 1..N of the previous month, decision #16). */
  comparison: {
    currentRange: { from: string; to: string };
    previousRange: { from: string; to: string };
    isPartialMonth: boolean;
    totalSpending: MoneyChange;
    income: MoneyChange;
    netCashFlowBuffer: MoneyChange;
    savingsRatePercent: { current: string | null; previous: string | null; changePoints: string | null };
    categories: { name: string; current: string; previous: string; changeAmount: string; changePercent: string | null }[];
  };
  /** Non-archived goals; lifetime figures. */
  savingsGoals: {
    name: string;
    target: string;
    saved: string;
    remaining: string;
    progressPercent: string;
    targetDate: string | null;
    status: SavingsGoalStatus;
  }[];
  recentTransactions: {
    /** How many of the period's transactions are listed (most recent first). */
    shown: number;
    totalInPeriod: number;
    items: { date: string; type: TransactionType; description: string; amount: string; category: string; paidBy: string }[];
  };
}

export interface MoneyChange {
  current: string;
  previous: string;
  changeAmount: string;
  /** null when the previous value isn't > 0. */
  changePercent: string | null;
}

export type PartnerLabel = 'Partner 1' | 'Partner 2';

/** `year`/`month` is after the month of `today` (`YYYY-MM-DD`, household timezone). */
export function isFutureMonth(year: number, month: number, today: string): boolean {
  const todayYear = parseInt(today.slice(0, 4), 10);
  const todayMonth = parseInt(today.slice(5, 7), 10);
  return year * 12 + month > todayYear * 12 + todayMonth;
}

/** Size bounds (#47): the context stays small and predictable whatever the household records. */
export const CONTEXT_LIMITS = {
  transactions: 100,
  descriptionLength: 120,
  nameLength: 60,
  categories: 40,
  goals: 20,
} as const;

// C0/C1 control characters, plus the Unicode line/paragraph separators and bidi overrides that can
// visually reorder text. Tabs and newlines become spaces.
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;

/**
 * User-entered text that goes into the data block (descriptions, category / goal / partner names):
 * control characters stripped, whitespace collapsed, truncated. It stays data, never instructions (#51).
 */
export function sanitizeDataText(value: string, maxLength: number): string {
  const clean = value.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim();
  return clean.length > maxLength ? `${clean.slice(0, maxLength - 1)}…` : clean;
}

/** Every money amount in the context, for the grounding check (#51 rule 3). Percentages excluded. */
export function moneyFiguresOf(context: FinanceContext): string[] {
  const t = context.totals;
  const c = context.comparison;
  const changes = [c.totalSpending, c.income, c.netCashFlowBuffer].flatMap((m) => [m.current, m.previous, m.changeAmount]);
  return [
    t.income,
    t.expenses,
    t.netCashFlowBuffer,
    t.savingsContributions,
    t.availableBalance,
    ...context.expenseCategories.flatMap((e) => [e.spent, e.budget, e.remaining]),
    ...changes,
    ...c.categories.flatMap((e) => [e.current, e.previous, e.changeAmount]),
    ...context.savingsGoals.flatMap((g) => [g.target, g.saved, g.remaining]),
    ...context.recentTransactions.items.map((i) => i.amount),
  ].filter((v): v is string => v !== null);
}
