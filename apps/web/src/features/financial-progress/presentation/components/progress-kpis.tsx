import { ArrowDownLeft, ArrowUpRight, Percent, Wallet } from 'lucide-react';
import type { FinancialProgressResponse, MoneyComparison } from '@tandem/shared';
import { useTranslation } from 'react-i18next';
import { KpiCard, KpiCardSkeleton } from '@/components/kpi-card';
import { MoneyAmount } from '@/components/money-amount';
import { formatMoney, formatPercent } from '@/lib/money';
import { directionOf, unsigned } from '@/features/financial-progress/domain/progress-display';
import { ChangeBadge, signedPercent, signedPoints } from '@/features/financial-progress/presentation/components/change-badge';

function signedMoney(value: string, currency: string): string {
  const d = directionOf(value);
  return `${d === 'up' ? '+' : d === 'down' ? '−' : ''}${formatMoney(unsigned(value), { currency })}`;
}

function MoneyKpi({
  label,
  icon,
  kpi,
  currency,
  higherIsBetter,
  previousLabel,
}: {
  label: string;
  icon: typeof Wallet;
  kpi: MoneyComparison;
  currency: string;
  higherIsBetter: boolean;
  previousLabel: string;
}) {
  const { t } = useTranslation(['progress', 'common']);
  return (
    <KpiCard
      label={label}
      icon={icon}
      value={<MoneyAmount amount={kpi.current} currency={currency} className="whitespace-normal" />}
      valueTitle={formatMoney(kpi.current, { currency })}
      badge={
        <ChangeBadge
          value={kpi.changePercent}
          label={kpi.changePercent === null ? t('common:notAvailable') : signedPercent(kpi.changePercent)}
          higherIsBetter={higherIsBetter}
        />
      }
      footer={
        <span className="tabular">{t('kpis.vs', { amount: formatMoney(kpi.previous, { currency }), period: previousLabel })}</span>
      }
    />
  );
}

/** The 4 comparison KPIs (decisions #16/#20): M vs M−1 over an equivalent period. */
export function ProgressKpis({ data, previousLabel }: { data: FinancialProgressResponse; previousLabel: string }) {
  const { kpis, currency } = data;
  const net = kpis.netCashFlowBuffer;
  const rate = kpis.savingsRate;
  const { t } = useTranslation(['progress', 'common']);
  return (
    <div className="grid gap-gutter sm:grid-cols-2">
      <MoneyKpi label={t('kpis.spending')} icon={ArrowUpRight} kpi={kpis.totalSpending} currency={currency} higherIsBetter={false} previousLabel={previousLabel} />
      <MoneyKpi label={t('kpis.income')} icon={ArrowDownLeft} kpi={kpis.householdIncome} currency={currency} higherIsBetter previousLabel={previousLabel} />
      <KpiCard
        label={t('kpis.buffer')}
        icon={Wallet}
        value={<MoneyAmount amount={net.current} currency={currency} className="whitespace-normal" />}
        valueTitle={formatMoney(net.current, { currency })}
        badge={<ChangeBadge value={net.changeAmount} label={signedMoney(net.changeAmount, currency)} higherIsBetter />}
        footer={
          <span className="tabular">
            {t('kpis.vs', { amount: formatMoney(net.previous, { currency }), period: previousLabel })}
            {net.changePercent !== null && ` · ${signedPercent(net.changePercent)}`}
          </span>
        }
      />
      <KpiCard
        label={t('kpis.savingsRate')}
        icon={Percent}
        value={
          <span className={rate.current === null ? 'text-headline-md text-on-surface-variant' : 'tabular'}>
            {formatPercent(rate.current)}
          </span>
        }
        badge={
          <ChangeBadge
            value={rate.changePoints}
            label={rate.changePoints === null ? t('common:notAvailable') : signedPoints(rate.changePoints)}
            higherIsBetter
          />
        }
        footer={<span className="tabular">{t('kpis.vs', { amount: formatPercent(rate.previous), period: previousLabel })}</span>}
      />
    </div>
  );
}

export function ProgressKpisSkeleton() {
  return (
    <div className="grid gap-gutter sm:grid-cols-2">
      {Array.from({ length: 4 }, (_, i) => (
        <KpiCardSkeleton key={i} />
      ))}
    </div>
  );
}
