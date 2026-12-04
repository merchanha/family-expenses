import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, PiggyBank, Wallet } from 'lucide-react';
import type { PeriodSummaryResponse } from '@tandem/shared';
import { MoneyAmount } from '@/components/money-amount';
import { formatMoney, formatPercent } from '@/lib/money';
import { cn } from '@/lib/utils';
import { KpiCard, KpiCardSkeleton } from '@/components/kpi-card';

/** Very large totals may wrap inside the card rather than overflow or ellipsize. */
const WRAP = 'whitespace-normal';

function isNegative(amount: string): boolean {
  return amount.trim().startsWith('-');
}

/** "0", "0.00": a string check for the empty-state copy, not arithmetic. */
function isZero(amount: string): boolean {
  return /^-?0+(?:\.0+)?$/.test(amount.trim());
}

export function SummaryKpis({ summary }: { summary: PeriodSummaryResponse }) {
  const net = summary.netCashFlowBuffer;
  const negative = isNegative(net);
  const { t } = useTranslation('dashboard');
  return (
    <div className="grid gap-gutter sm:grid-cols-2">
      <KpiCard
        label={t('kpis.income')}
        icon={ArrowDownLeft}
        value={<MoneyAmount amount={summary.income} currency={summary.currency} className={WRAP} />}
        valueTitle={formatMoney(summary.income, { currency: summary.currency })}
        footer={<span className="text-positive-text">{t('kpis.incomeFooter')}</span>}
      />
      <KpiCard
        label={t('kpis.expenses')}
        icon={ArrowUpRight}
        value={<MoneyAmount amount={summary.expenses} currency={summary.currency} className={WRAP} />}
        valueTitle={formatMoney(summary.expenses, { currency: summary.currency })}
        footer={<span className="tabular">{t('kpis.transactions', { count: summary.transactionCount })}</span>}
      />
      <KpiCard
        label={t('kpis.buffer')}
        icon={Wallet}
        value={<MoneyAmount amount={net} currency={summary.currency} className={cn(WRAP, negative && 'text-negative')} />}
        valueTitle={formatMoney(net, { currency: summary.currency })}
        badge={
          <span className={negative ? 'rounded-full bg-negative-container px-2 py-0.5 text-label-sm text-danger-text' : 'rounded-full bg-positive-container px-2 py-0.5 text-label-sm text-positive-text'}>
            {negative ? t('kpis.overspent') : t('kpis.liquid')}
          </span>
        }
        footer={t('kpis.bufferFooter')}
      />
      <KpiCard
        label={t('kpis.savings')}
        icon={PiggyBank}
        value={<MoneyAmount amount={summary.savingsContributions} currency={summary.currency} className={WRAP} />}
        valueTitle={formatMoney(summary.savingsContributions, { currency: summary.currency })}
        footer={
          <div className="flex flex-col gap-1">
            <span>{isZero(summary.savingsContributions) ? t('kpis.noContributions') : t('kpis.savedToGoals')}</span>
            <dl className="flex flex-col gap-0.5">
              <div className="flex flex-wrap justify-between gap-x-space-sm">
                <dt>{t('kpis.availableBalance')}</dt>
                <dd>
                  <MoneyAmount
                    amount={summary.availableBalance}
                    currency={summary.currency}
                    className={isNegative(summary.availableBalance) ? 'text-danger-text' : 'text-on-surface'}
                  />
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-space-sm">
                <dt>{t('kpis.savingsRate')}</dt>
                <dd className="tabular text-on-surface">{formatPercent(summary.savingsRate)}</dd>
              </div>
            </dl>
            <Link to="/goals" className="inline-flex min-h-10 pointer-coarse:min-h-11 items-center gap-1 self-start text-label-md text-secondary hover:underline">
              {t('kpis.viewGoals')}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        }
      />
    </div>
  );
}

export function SummaryKpisSkeleton() {
  return (
    <div className="grid gap-gutter sm:grid-cols-2">
      {Array.from({ length: 4 }, (_, i) => (
        <KpiCardSkeleton key={i} />
      ))}
    </div>
  );
}
