// Public entry point of the notifications feature (decision #26): transactions, budgets and savings call
// AlertEvaluator after their writes. Test doubles live in ./testing.
export { AlertEvaluator, type BudgetTouch, type ExpenseTouch, type GoalProgressTouch } from './application/alert-evaluator';
export { NotificationsModule } from './notifications.module';
