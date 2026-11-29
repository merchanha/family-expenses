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
 * A savings goal right after a committed contribution create/update or target edit (decision #40).
 * Figures are the goal's own, computed by the savings domain: decimal strings, progress already
 * rounded half-up to 2 dp.
 */
export interface GoalProgressTouch {
  goalId: string;
  goalName: string;
  archived: boolean;
  currentAmount: string;
  targetAmount: string;
  progressPercent: string;
}

/**
 * Public entry point of the notifications module for financial writes (decision #26). Called by
 * transaction, budget and savings use cases AFTER their write has committed. Implementations never throw:
 * a failed evaluation is logged and swallowed so the financial write still succeeds.
 */
export abstract class AlertEvaluator {
  /** Expense transaction create / update (old and new) / delete → budget + spending-increase alerts. */
  abstract afterExpenseChanges(householdId: string, touched: readonly ExpenseTouch[]): Promise<void>;
  /** Budget upsert / copy-previous-month → budget alerts only. */
  abstract afterBudgetChanges(householdId: string, touched: readonly BudgetTouch[]): Promise<void>;
  /** Contribution create / update, goal target edit → goal milestone alerts (never for archived goals). */
  abstract afterGoalProgress(householdId: string, goal: GoalProgressTouch): Promise<void>;
}
