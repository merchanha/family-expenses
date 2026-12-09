import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateCategoryInput, UpdateCategoryInput } from '@tandem/shared';
import { categoryKeys } from '@/features/categories/application/category-keys';
import { createCategory, deleteCategory, updateCategory } from '@/features/categories/infrastructure/categories-api';

/**
 * Category changes show up wherever a category is embedded: transactions (name/icon/color),
 * the envelopes on Categories & Budgets (`budgets`, one per active category plus inactive ones
 * with spending) and the dashboard's spending-by-category chart (`summaries`), so all of them refresh (FOR-141).
 */
function useInvalidateCategories() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: categoryKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      queryClient.invalidateQueries({ queryKey: ['budgets'] }),
      queryClient.invalidateQueries({ queryKey: ['summaries'] }),
    ]);
}

export function useCreateCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({ mutationFn: (input: CreateCategoryInput) => createCategory(input), onSuccess: invalidate });
}

export function useUpdateCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCategoryInput }) => updateCategory(id, input),
    onSuccess: invalidate,
  });
}

export function useDeleteCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({ mutationFn: (id: string) => deleteCategory(id), onSuccess: invalidate });
}
