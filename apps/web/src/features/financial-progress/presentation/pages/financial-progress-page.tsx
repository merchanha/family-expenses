import type { ReactNode } from 'react';
import { CalendarClock, ChartColumn } from 'lucide-react';
import { ApiErrorCode, type ProgressWindow } from '@tandem/shared';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useMonthFilter } from '@/hooks/use-month-filter';
import { ApiError } from '@/lib/api';
import { monthLabel } from '@/lib/month';
import { cn } from '@/lib/utils';
import { usePartnerFilter } from '@/features/households';
import { useFinancialProgress } from '@/features/financial-progress/application/use-financial-progress';
import { useProgressWindow } from '@/features/financial-progress/application/use-progress-window';
import { comparisonLabel, rangeLabel } from '@/features/financial-progress/domain/progress-display';
import { CategoryVariation } from '@/features/financial-progress/presentation/components/category-variation';
import { ProgressKpis, ProgressKpisSkeleton } from '@/features/financial-progress/presentation/components/progress-kpis';
import { TrendChart } from '@/features/financial-progress/presentation/components/trend-chart';

const WINDOWS: ProgressWindow[] = ['MOM', '3M', '6M'];

function Panel({ id, title, description, aside, children }: { id: string; title: string; description?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-space-md rounded-lg border border-hairline bg-surface-container-lowest p-space-lg shadow-level-1">
      <div className="flex flex-wrap items-start justify-between gap-space-sm">
        <div className="min-w-0">
          <h3 id={id} className="font-headline text-headline-sm text-on-surface">
            {title}
          </h3>
          {description && <p className="text-body-sm text-on-surface-variant">{description}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Financial Progress (design/financial_progress_comparison; decisions #16/#20). */
export function FinancialProgressPage() {
  const { month } = useMonthFilter();
  const [partner] = usePartnerFilter();
  const [trendWindow, setTrendWindow] = useProgressWindow();
  const { t } = useTranslation('progress');
  const query = useFinancialProgress({ year: month.year, month: month.month, window: trendWindow, partner });
  const label = monthLabel(month);
  const future = query.error instanceof ApiError && query.error.code === ApiErrorCode.FUTURE_PERIOD;
  const data = query.data;

  return (
    <div className="flex flex-col gap-space-xl">
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg-mobile text-on-surface md:text-headline-lg">{t('title')}</h2>
        <p className="text-body-md text-on-surface-variant">
          {data ? comparisonLabel(data.current, data.previous) : label}
          {data?.isPartial ? t('sameDays') : ''}
          {partner ? t('filtered') : ''}
        </p>
      </div>

      {query.isPending ? (
        <>
          <ProgressKpisSkeleton />
          <Skeleton className="h-80 w-full rounded-lg" />
        </>
      ) : future ? (
        <EmptyState
          icon={CalendarClock}
          title={t('futureTitle', { month: label })}
          description={t('futureHint')}
        />
      ) : query.isError && !data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} title={t('loadError')} />
      ) : data ? (
        <div className={cn('flex flex-col gap-space-xl transition-opacity', query.isPlaceholderData && 'opacity-60')} aria-busy={query.isFetching}>
          <ProgressKpis data={data} previousLabel={rangeLabel(data.previous)} />

          <Panel
            id="progress-trend"
            title={t('trend.title')}
            description={t('trend.description')}
            aside={
              <div role="group" aria-label={t('windows.label')} className="flex rounded-base bg-surface-container p-0.5">
                {WINDOWS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={trendWindow === w}
                    onClick={() => setTrendWindow(w)}
                    className={cn(
                      'min-h-10 pointer-coarse:min-h-11 rounded-[6px] px-space-sm text-label-sm sm:px-space-md',
                      trendWindow === w ? 'bg-surface-container-lowest text-on-surface shadow-sm' : 'text-on-surface-variant hover:text-on-surface',
                    )}
                  >
                    {t(`windows.${w}`)}
                  </button>
                ))}
              </div>
            }
          >
            {data.trend.length === 0 ? (
              <EmptyState icon={ChartColumn} title={t('trend.empty')} />
            ) : (
              <TrendChart trend={data.trend} currency={data.currency} />
            )}
          </Panel>

          <Panel
            id="progress-categories"
            title={t('categories.title')}
            description={t('categories.description', { period: comparisonLabel(data.current, data.previous) })}
          >
            <CategoryVariation
              rows={data.categories}
              currency={data.currency}
              currentLabel={rangeLabel(data.current)}
              previousLabel={rangeLabel(data.previous)}
            />
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
