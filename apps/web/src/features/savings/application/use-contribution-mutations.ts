import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateContributionInput, UpdateContributionInput } from '@tandem/shared';
import { invalidateSavingsQueries } from '@/features/savings/application/invalidate-savings-queries';
import { createContribution, deleteContribution, updateContribution } from '@/features/savings/infrastructure/savings-api';

/** No optimistic updates: amounts and progress always come back from the server (CLAUDE.md §6). */
function useInvalidate() {
  const queryClient = useQueryClient();
  return () => invalidateSavingsQueries(queryClient);
}

export function useCreateContribution() {
  const onSuccess = useInvalidate();
  return useMutation({
    mutationFn: ({ goalId, input }: { goalId: string; input: CreateContributionInput }) => createContribution(goalId, input),
    onSuccess,
  });
}

export function useUpdateContribution() {
  const onSuccess = useInvalidate();
  return useMutation({
    mutationFn: ({ goalId, id, input }: { goalId: string; id: string; input: UpdateContributionInput }) => updateContribution(goalId, id, input),
    onSuccess,
  });
}

export function useDeleteContribution() {
  const onSuccess = useInvalidate();
  return useMutation({ mutationFn: ({ goalId, id }: { goalId: string; id: string }) => deleteContribution(goalId, id), onSuccess });
}
