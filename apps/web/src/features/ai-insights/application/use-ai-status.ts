import { useQuery } from '@tanstack/react-query';
import { aiKeys } from '@/features/ai-insights/application/ai-insights-keys';
import { msUntilReset } from '@/features/ai-insights/domain/ai-display';
import { getAiStatus } from '@/features/ai-insights/infrastructure/ai-insights-api';

/**
 * AI flag, availability and today's household usage (PO #45). Refetches on focus and, while a daily
 * cap is reached, again at `resetsAt`, so disabled inputs re-enable after midnight (PO #46).
 */
export function useAiStatus() {
  return useQuery({
    queryKey: aiKeys.status(),
    queryFn: getAiStatus,
    staleTime: 60_000,
    refetchInterval: (query) => msUntilReset(query.state.data?.usage),
  });
}

/** True only once the status has loaded and the flag is on: nothing AI renders while it loads or on error. */
export function useAiEnabled(): boolean {
  return useAiStatus().data?.enabled === true;
}
