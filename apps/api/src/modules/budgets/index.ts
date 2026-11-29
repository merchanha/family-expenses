// Public entry point of the budgets feature for other modules. Pure domain functions only:
// no Nest module here, so notifications can import it without a budgets ↔ notifications cycle.
export { budgetStatus, calculateEnvelope, type EnvelopeFigures } from './domain/budget-utilization';
// Read-only envelope query (ai-insights context, #47). It imports no Nest module, so no cycle either.
export { GetBudgetUtilizationQuery } from './application/get-budget-utilization.query';
