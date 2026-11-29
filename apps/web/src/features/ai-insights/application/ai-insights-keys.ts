/** Query keys for the AI feature. Status carries the daily usage, so AI calls invalidate it. */
export const aiKeys = {
  all: ['ai'] as const,
  status: () => [...aiKeys.all, 'status'] as const,
  summaries: () => [...aiKeys.all, 'monthly-summary'] as const,
  summary: (year: number, month: number) => [...aiKeys.summaries(), { year, month }] as const,
};
