import { CircleGauge, PiggyBank, Wallet } from 'lucide-react';
import type { EnvelopeSummary as EnvelopeSummaryData } from '@tandem/shared';
import { useTranslation } from 'react-i18next';
import { KpiCard, KpiCardSkeleton } from '@/components/kpi-card';
import { MoneyAmount } from '@/components/money-amount';
import { formatMoney, formatPercent } from '@/lib/money';
import { cn } from '@/lib/utils';
import { isNegativeAmount } from '@/features/budgets/domain/budget-display';
import { BudgetStatusBadge } from '@/features/budgets/presentation/components/budget-status-badge';
import { UtilizationBar } from '@/features/budgets/presentation/components/utilization-bar';

interface EnvelopeSummaryProps {
  summary: EnvelopeSummaryData;
  currency: string;
}

/** Monthly Allocation / Consumed / Remaining (decision #18). Server values only. */
export function EnvelopeSummary({ summary, currency }: EnvelopeSummaryProps) {
  const over = isNegativeAmount(summary.remaining);
  const { t } = useTranslation('budgets');
  return (
    <div className="grid gap-gutter md:grid-cols-2 xl:grid-cols-3">
      <KpiCard
        label={t('summary.allocation')}
        icon={Wallet}
        value={<MoneyAmount amount={summary.monthlyAllocation} currency={currency} className="whitespace-normal" />}
        valueTitle={formatMoney(summary.monthlyAllocation, { currency })}
        footer={
          <span className="tabular">{t('summary.across', { count: summary.budgetCount })}</span>
        }
      />
      <KpiCard
        label={t('summary.consumed')}
        icon={CircleGauge}
        value={<MoneyAmount amount={summary.consumed} currency={currency} className="whitespace-normal" />}
        valueTitle={formatMoney(summary.consumed, { currency })}
        badge={summary.status && <BudgetStatusBadge status={summary.status} />}
        footer={
          <div className="flex flex-col gap-1.5">
            <UtilizationBar utilization={summary.consumedPercent} status={summary.status} />
            <span className="tabular">
              {summary.consumedPercent === null
                ? t('summary.noBudgets')
                : t('summary.ofAllocation', { percent: formatPercent(summary.consumedPercent) })}
            </span>
          </div>
        }
      />
      <KpiCard
        label={t('summary.remaining')}
        icon={PiggyBank}
        value={
          <MoneyAmount
            amount={summary.remaining}
            currency={currency}
            className={cn('whitespace-normal', over && 'text-negative')}
          />
        }
        valueTitle={formatMoney(summary.remaining, { currency })}
        footer={over ? <span className="text-danger-text">{t('summary.over')}</span> : t('summary.formula')}
      />
    </div>
  );
}

export function EnvelopeSummarySkeleton() {
  return (
    <div className="grid gap-gutter md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 3 }, (_, i) => (
        <KpiCardSkeleton key={i} />
      ))}
    </div>
  );
}
