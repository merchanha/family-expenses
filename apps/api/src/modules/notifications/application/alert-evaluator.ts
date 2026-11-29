/** An expense row as it was before or is after a write (only EXPENSE rows are passed). */
export interface ExpenseTouch {
  categoryId: string;
  /** `YYYY-MM-DD`. */
  transactionDate: string;
}

export interface BudgetTouch {
  categoryId: string;
  year: number;
  month: number;
}

/**
 * Public entry point of the notifications module for financial writes (decision #26). Called by
 * transaction and budget use cases AFTER their write has committed. Implementations never throw:
 * a failed evaluation is logged and swallowed so the financial write still succeeds.
 */
export abstract class AlertEvaluator {
  /** Expense transaction create / update (old and new) / delete → budget + spending-increase alerts. */
  abstract afterExpenseChanges(householdId: string, touched: readonly ExpenseTouch[]): Promise<void>;
  /** Budget upsert / copy-previous-month → budget alerts only. */
  abstract afterBudgetChanges(householdId: string, touched: readonly BudgetTouch[]): Promise<void>;
}
