import { RefreshCw, Sparkles } from 'lucide-react';
import type { AiMonthlySummary } from '@tandem/shared';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { FormAlert } from '@/components/form-alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { relativeTime } from '@/features/notifications';
import { aiErrorMessage, HIGHLIGHT_LABELS } from '@/features/ai-insights/domain/ai-display';
import { AiPanel, CopilotMark } from '@/features/ai-insights/presentation/components/ai-panel';
import { AiText } from '@/features/ai-insights/presentation/components/ai-text';
import { SuggestionList } from '@/features/ai-insights/presentation/components/suggestion-list';

interface MonthlySummaryCardProps {
  monthLabel: string;
  summary: AiMonthlySummary | null | undefined;
  isLoading: boolean;
  loadError: unknown;
  onRetryLoad: () => void;
  onGenerate: () => void;
  isGenerating: boolean;
  generateError: unknown;
  /** Why Generate is disabled (unavailable, cap reached, future month), or null when it can run. */
  blockedReason: string | null;
  /** "{n} of {limit} summaries left today", or null when unknown. */
  allowance: string | null;
  timeZone: string;
  /** Kept on suggestion links (`?month=`). */
  search: string;
}

/** Monthly summary (PO #48, #53a): cached, generated only on demand, with highlights and suggestions. */
export function MonthlySummaryCard({
  monthLabel,
  summary,
  isLoading,
  loadError,
  onRetryLoad,
  onGenerate,
  isGenerating,
  generateError,
  blockedReason,
  allowance,
  timeZone,
  search,
}: MonthlySummaryCardProps) {
  const hasSummary = !!summary;
  const description = summary ? (
    <>
      Generated <time dateTime={summary.generatedAt}>{relativeTime(summary.generatedAt, timeZone).toLowerCase()}</time>
    </>
  ) : (
    `What Co-pilot sees in ${monthLabel}`
  );

  return (
    <AiPanel
      title={`${monthLabel} summary`}
      description={description}
      icon={
        <CopilotMark>
          <Sparkles className="size-4" />
        </CopilotMark>
      }
      aside={
        !isLoading &&
        !loadError && (
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <Button
              variant={hasSummary ? 'secondary' : 'default'}
              onClick={onGenerate}
              disabled={isGenerating || blockedReason !== null}
            >
              {hasSummary ? <RefreshCw aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
              {isGenerating ? 'Generating…' : hasSummary ? 'Regenerate' : 'Generate summary'}
            </Button>
            {allowance && <span className="text-body-sm text-on-surface-variant">{allowance}</span>}
          </div>
        )
      }
    >
      {blockedReason && !isLoading && !loadError && <p className="text-body-sm text-on-surface-variant">{blockedReason}</p>}
      <FormAlert message={generateError && blockedReason === null ? aiErrorMessage(generateError, timeZone) : null} />

      {isLoading ? (
        <div className="flex flex-col gap-space-sm" aria-label="Loading summary">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : loadError ? (
        <ErrorState error={loadError} onRetry={onRetryLoad} title="Couldn't load the summary" />
      ) : !summary ? (
        <EmptyState
          icon={Sparkles}
          title={`No summary for ${monthLabel} yet`}
          description="Generate one when you're ready. Co-pilot only reads your recorded data; it never changes anything."
        />
      ) : (
        <div className="flex flex-col gap-space-md" aria-busy={isGenerating}>
          <AiText text={summary.narrative} className="text-body-lg" />
          {summary.highlights.length > 0 && (
            <ul aria-label="Highlights" className="flex flex-col gap-space-sm">
              {summary.highlights.map((h, i) => (
                <li key={i} className="flex flex-col gap-1 rounded-base bg-surface-container-low px-space-md py-space-sm sm:flex-row sm:items-baseline sm:gap-space-sm">
                  <span className="shrink-0 text-label-sm uppercase text-on-surface-variant">{HIGHLIGHT_LABELS[h.kind]}</span>
                  <span className="text-body-md text-on-surface">{h.text}</span>
                </li>
              ))}
            </ul>
          )}
          <SuggestionList suggestions={summary.suggestions} search={search} />
        </div>
      )}
    </AiPanel>
  );
}
