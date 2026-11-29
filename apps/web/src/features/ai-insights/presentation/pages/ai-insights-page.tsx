import { Navigate, useSearchParams } from 'react-router-dom';
import { DEFAULT_TIMEZONE } from '@tandem/shared';
import { AlertCircle } from 'lucide-react';
import { ErrorState } from '@/components/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useMonthFilter } from '@/hooks/use-month-filter';
import { compareMonths, monthLabel } from '@/lib/month';
import { useCurrentHousehold } from '@/features/households';
import { useAiStatus } from '@/features/ai-insights/application/use-ai-status';
import { useCopilotChat } from '@/features/ai-insights/application/use-copilot-chat';
import { useGenerateMonthlySummary, useMonthlySummary } from '@/features/ai-insights/application/use-monthly-summary';
import { AI_UNAVAILABLE_MESSAGE, capMessage, questionsLeft, summariesLeft } from '@/features/ai-insights/domain/ai-display';
import { AiDisclaimer } from '@/features/ai-insights/presentation/components/ai-disclaimer';
import { CopilotChat } from '@/features/ai-insights/presentation/components/copilot-chat';
import { MonthlySummaryCard } from '@/features/ai-insights/presentation/components/monthly-summary-card';

const FUTURE_MONTH_MESSAGE = 'Summaries are available for the current month and earlier.';

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** AI Insights (design/ai_financial_insights cut down per PO #53): monthly summary, suggestions, Co-pilot chat. */
export function AiInsightsPage() {
  const status = useAiStatus();
  const enabled = status.data?.enabled === true;
  const { month, current } = useMonthFilter();
  const [params] = useSearchParams();
  const { data: household } = useCurrentHousehold();
  const timeZone = household?.household.timezone ?? DEFAULT_TIMEZONE;
  const summary = useMonthlySummary(month, enabled);
  const generate = useGenerateMonthlySummary();
  const chat = useCopilotChat();

  if (status.isPending) {
    return (
      <div className="flex flex-col gap-space-lg" aria-label="Loading AI Insights">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }
  if (status.isError) {
    return <ErrorState error={status.error} onRetry={() => void status.refetch()} title="Couldn't load AI Insights" />;
  }
  // Flag off: the feature doesn't exist (PO #45).
  if (!status.data.enabled) return <Navigate to="/dashboard" replace />;

  const { available, usage } = status.data;
  const label = monthLabel(month);
  const kept = params.get('month');
  const search = kept ? `?month=${kept}` : '';
  const qLeft = questionsLeft(usage);
  const sLeft = summariesLeft(usage);
  const isFuture = compareMonths(month, current) > 0;
  // A generation started for another month doesn't belong to this view.
  const generatingThisMonth = !!generate.variables && compareMonths(generate.variables, month) === 0;

  const capped = capMessage(usage?.resetsAt, timeZone);
  const summaryBlocked = !available
    ? AI_UNAVAILABLE_MESSAGE
    : sLeft === 0
      ? capped
      : isFuture
        ? FUTURE_MONTH_MESSAGE
        : null;
  const chatBlocked = !available ? AI_UNAVAILABLE_MESSAGE : qLeft === 0 ? capped : null;

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="flex flex-col gap-1">
        <p className="w-fit rounded-full bg-secondary-fixed px-2.5 py-0.5 text-label-sm uppercase text-on-secondary-fixed">
          Tandem Co-pilot
        </p>
        <h2 className="font-headline text-display-lg-mobile text-on-surface md:text-display-lg">AI Insights</h2>
        <p className="max-w-2xl text-body-lg text-on-surface-variant">
          Tandem Co-pilot reads your recorded data and suggests. You decide what to change.
        </p>
        <AiDisclaimer />
      </div>

      {!available && (
        <div role="alert" className="flex items-start gap-space-sm rounded-lg border border-warning-border bg-warning-container px-space-md py-space-sm text-body-md text-warning-text">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{AI_UNAVAILABLE_MESSAGE} You can still read any summary that was already generated.</span>
        </div>
      )}

      <MonthlySummaryCard
        monthLabel={label}
        summary={summary.data}
        isLoading={summary.isPending}
        loadError={summary.isError && summary.data === undefined ? summary.error : null}
        onRetryLoad={() => void summary.refetch()}
        onGenerate={() => generate.mutate(month)}
        isGenerating={generate.isPending && generatingThisMonth}
        generateError={generatingThisMonth ? generate.error : null}
        blockedReason={summaryBlocked}
        allowance={usage && sLeft !== null ? `${sLeft} of ${plural(usage.summariesLimit, 'summary', 'summaries')} left today` : null}
        timeZone={timeZone}
        search={search}
      />

      <CopilotChat
        monthLabel={label}
        messages={chat.messages}
        onSend={(question) => chat.send(question, month)}
        onClear={chat.clear}
        isPending={chat.isPending}
        error={chat.error}
        blockedReason={chatBlocked}
        timeZone={timeZone}
        allowance={qLeft !== null ? `${plural(qLeft, 'question', 'questions')} left today` : null}
      />
    </div>
  );
}
