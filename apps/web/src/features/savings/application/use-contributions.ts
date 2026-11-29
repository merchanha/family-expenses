import { useQuery } from '@tanstack/react-query';
import { savingsKeys } from '@/features/savings/application/savings-keys';
import { listContributions } from '@/features/savings/infrastructure/savings-api';

/** Contribution history of one goal; idle until a goal is chosen. */
export function useContributions(goalId: string | null) {
  return useQuery({
    queryKey: savingsKeys.contributions(goalId ?? ''),
    queryFn: () => listContributions(goalId!),
    enabled: !!goalId,
  });
}
