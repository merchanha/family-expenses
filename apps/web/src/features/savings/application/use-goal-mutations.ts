import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateSavingsGoalInput, UpdateSavingsGoalInput } from '@tandem/shared';
import { invalidateSavingsQueries } from '@/features/savings/application/invalidate-savings-queries';
import {
  archiveSavingsGoal,
  createSavingsGoal,
  deleteSavingsGoal,
  unarchiveSavingsGoal,
  updateSavingsGoal,
} from '@/features/savings/infrastructure/savings-api';

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => invalidateSavingsQueries(queryClient);
}

export function useCreateSavingsGoal() {
  const onSuccess = useInvalidate();
  return useMutation({ mutationFn: (input: CreateSavingsGoalInput) => createSavingsGoal(input), onSuccess });
}

export function useUpdateSavingsGoal() {
  const onSuccess = useInvalidate();
  return useMutation({ mutationFn: ({ id, input }: { id: string; input: UpdateSavingsGoalInput }) => updateSavingsGoal(id, input), onSuccess });
}

export function useDeleteSavingsGoal() {
  const onSuccess = useInvalidate();
  return useMutation({ mutationFn: (id: string) => deleteSavingsGoal(id), onSuccess });
}

/** Archive or unarchive (#33): the server re-derives the status. */
export function useSetGoalArchived() {
  const onSuccess = useInvalidate();
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) => (archived ? archiveSavingsGoal(id) : unarchiveSavingsGoal(id)),
    onSuccess,
  });
}
