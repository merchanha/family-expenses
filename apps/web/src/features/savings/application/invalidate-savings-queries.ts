import type { QueryClient } from '@tanstack/react-query';
import { savingsKeys } from '@/features/savings/application/savings-keys';

/**
 * Every goal or contribution write moves goal progress, the period summary (dashboard
 * savingsContributions / Available Balance, #37/#38) and may raise a goal milestone alert (#40, #42).
 * Other roots are named, not imported, so savings doesn't depend on those features.
 * Financial Progress is unchanged in P5 (#39), and contributions never touch transactions or budgets.
 */
const OTHER_ROOTS = ['summaries', 'notifications'] as const;

export function invalidateSavingsQueries(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: savingsKeys.all }),
    ...OTHER_ROOTS.map((root) => queryClient.invalidateQueries({ queryKey: [root] })),
  ]).then(() => undefined);
}
