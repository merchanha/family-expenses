import { Navigate, useSearchParams } from 'react-router-dom';
import { DEFAULT_TIMEZONE } from '@tandem/shared';
import { AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useMonthFilter } from '@/hooks/use-month-filter';
import { compareMonths, monthInText } from '@/lib/month';
import { useCurrentHousehold } from '@/features/households';
import { useAiStatus } from '@/features/ai-insights/application/use-ai-status';
import { useCopilotChat } from '@/features/ai-insights/application/use-copilot-chat';
import { useGenerateMonthlySummary, useMonthlySummary } from '@/features/ai-insights/application/use-monthly-summary';
import { aiUnavailableMessage, capMessage, questionsLeft, summariesLeft } from '@/features/ai-insights/domain/ai-display';
import { AiDisclaimer } from '@/features/ai-insights/presentation/components/ai-disclaimer';
import { CopilotChat } from '@/features/ai-insights/presentation/components/copilot-chat';
import { MonthlySummaryCard } from '@/features/ai-insights/presentation/components/monthly-summary-card';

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
  const { t } = useTranslation('ai');

  if (status.isPending) {
    return (
      <div className="flex flex-col gap-space-lg" aria-label={t('page.loading')}>
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }
  if (status.isError) {
    return <ErrorState error={status.error} onRetry={() => void status.refetch()} title={t('page.loadError')} />;
  }
  // Flag off: the feature doesn't exist (PO #45).
  if (!status.data.enabled) return <Navigate to="/dashboard" replace />;

  const { available, usage } = status.data;
  // Both cards use the month inside sentences ("Resumen de noviembre de 2026").
  const label = monthInText(month);
  const kept = params.get('month');
  const search = kept ? `?month=${kept}` : '';
  const qLeft = questionsLeft(usage);
  const sLeft = summariesLeft(usage);
  const isFuture = compareMonths(month, current) > 0;
  // A generation started for another month doesn't belong to this view.
  const generatingThisMonth = !!generate.variables && compareMonths(generate.variables, month) === 0;

  const capped = capMessage(usage?.resetsAt, timeZone);
  const unavailable = aiUnavailableMessage();
  const summaryBlocked = !available
    ? unavailable
    : sLeft === 0
      ? capped
      : isFuture
        ? t('page.futureMonth')
        : null;
  const chatBlocked = !available ? unavailable : qLeft === 0 ? capped : null;

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="flex flex-col gap-1">
        <p className="w-fit rounded-full bg-secondary-fixed px-2.5 py-0.5 text-label-sm uppercase text-on-secondary-fixed">
          {t('page.eyebrow')}
        </p>
        <h2 className="font-headline text-display-lg-mobile text-on-surface md:text-display-lg">{t('page.title')}</h2>
        <p className="max-w-2xl text-body-lg text-on-surface-variant">{t('page.subtitle')}</p>
        <AiDisclaimer />
      </div>

      {!available && (
        <div role="alert" className="flex items-start gap-space-sm rounded-lg border border-warning-border bg-warning-container px-space-md py-space-sm text-body-md text-warning-text">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {unavailable} {t('page.unavailableNote')}
          </span>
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
        allowance={usage && sLeft !== null ? t('page.summariesLeft', { count: sLeft, limit: usage.summariesLimit }) : null}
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
        allowance={qLeft !== null ? t('page.questionsLeft', { count: qLeft }) : null}
      />
    </div>
  );
}
