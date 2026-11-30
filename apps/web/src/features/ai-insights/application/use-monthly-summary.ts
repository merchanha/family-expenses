import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { aiKeys } from '@/features/ai-insights/application/ai-insights-keys';
import { generateMonthlySummary, getMonthlySummary } from '@/features/ai-insights/infrastructure/ai-insights-api';
import type { YearMonth } from '@/lib/month';

/** The cached summary for a month (null when none). Only call when AI is enabled: otherwise the route is 404. */
export function useMonthlySummary(month: YearMonth, enabled: boolean) {
  return useQuery({
    queryKey: aiKeys.summary(month.year, month.month),
    queryFn: () => getMonthlySummary(month.year, month.month),
    enabled,
    select: (data) => data.summary,
  });
}

/** Generate / Regenerate. Success replaces the cached summary; any outcome refreshes the usage counts. */
export function useGenerateMonthlySummary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (month: YearMonth) => generateMonthlySummary({ year: month.year, month: month.month }),
    onSuccess: (data, month) => {
      queryClient.setQueryData(aiKeys.summary(month.year, month.month), data);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.status() }),
  });
}
