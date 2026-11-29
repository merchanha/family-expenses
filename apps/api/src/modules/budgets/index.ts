// Public entry point of the budgets feature for other modules. Pure domain functions only:
// no Nest module here, so notifications can import it without a budgets ↔ notifications cycle.
export { budgetStatus, calculateEnvelope, type EnvelopeFigures } from './domain/budget-utilization';
