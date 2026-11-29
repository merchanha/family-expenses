/** Root is `savings`; goals and contributions live under it so one invalidation refreshes both. */
export const savingsKeys = {
  all: ['savings'] as const,
  goals: () => [...savingsKeys.all, 'goals'] as const,
  contributions: (goalId: string) => [...savingsKeys.all, 'contributions', goalId] as const,
};
