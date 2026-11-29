// Public entry point of the notifications feature (decision #26): transactions and budgets call
// AlertEvaluator after their writes. Test doubles live in ./testing.
export { AlertEvaluator, type BudgetTouch, type ExpenseTouch } from './application/alert-evaluator';
export { NotificationsModule } from './notifications.module';
