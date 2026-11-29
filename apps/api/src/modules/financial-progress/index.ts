// Public entry point of the financial-progress feature for other modules (pure domain functions).
export { resolveComparisonPeriods, variationPercent, type ComparisonPeriods, type DateRange } from './domain/month-comparison';
// Read-only comparison query (ai-insights context, #47).
export { GetFinancialProgressQuery } from './application/get-financial-progress.query';
