import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from 'recharts';
import type { CashFlowPoint } from '@tandem/shared';
import { Trans, useTranslation } from 'react-i18next';
import { moneyAxisWidth } from '@/lib/chart-axis';
import { formatMoney, formatMoneyCompact } from '@/lib/money';
import { plotValue, shortDayLabel } from '@/features/dashboard/domain/chart-display';

interface CashFlowChartProps {
  points: CashFlowPoint[];
  currency: string;
}

interface Row {
  date: string;
  income: number;
  expenses: number;
  point: CashFlowPoint;
}

const SERIES = [
  { key: 'income', color: 'var(--chart-income)' },
  { key: 'expenses', color: 'var(--chart-expenses)' },
] as const;

function CashFlowTooltip({ active, payload, currency }: TooltipProps<number, string> & { currency: string }) {
  const { t } = useTranslation('dashboard');
  const row = active ? (payload?.[0]?.payload as Row | undefined) : undefined;
  if (!row) return null;
  return (
    <div className="max-w-[220px] rounded-md border border-hairline bg-surface-container-lowest px-space-sm py-space-xs text-body-sm break-words whitespace-normal shadow-level-2">
      <p className="text-label-sm text-on-surface-variant">{shortDayLabel(row.date)}</p>
      <p className="tabular text-on-surface">{t('cashFlow.tooltipIncome', { amount: formatMoney(row.point.cumulativeIncome, { currency }) })}</p>
      <p className="tabular text-on-surface">{t('cashFlow.tooltipExpenses', { amount: formatMoney(row.point.cumulativeExpenses, { currency }) })}</p>
    </div>
  );
}

/**
 * Cumulative income vs expenses per day (decision #17): actuals only — no projection. The current
 * month stops at today. Values come from the API; strings become numbers for plotting only.
 */
export function CashFlowChart({ points, currency }: CashFlowChartProps) {
  const rows: Row[] = points.map((p) => ({
    date: p.date,
    income: plotValue(p.cumulativeIncome),
    expenses: plotValue(p.cumulativeExpenses),
    point: p,
  }));
  const last = points.at(-1);
  const axisWidth = moneyAxisWidth(points.flatMap((p) => [p.cumulativeIncome, p.cumulativeExpenses]), currency);
  const { t } = useTranslation('dashboard');

  return (
    <figure className="flex flex-col gap-space-sm">
      {/* PO #71: fixed parent height (220 / 280px), never `aspect` alone. */}
      <div className="h-[220px] w-full md:h-[280px]" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--hairline)" />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => shortDayLabel(d)}
              tick={{ fontSize: 12, fill: 'var(--on-surface-variant)' }}
              tickLine={false}
              axisLine={{ stroke: 'var(--outline-variant)' }}
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis
              tickFormatter={(v: number) => formatMoneyCompact(String(v), { currency })}
              tick={{ fontSize: 12, fill: 'var(--on-surface-variant)' }}
              tickLine={false}
              axisLine={false}
              width={axisWidth}
              tickCount={4}
            />
            <Tooltip allowEscapeViewBox={{ x: false, y: false }} wrapperStyle={{ maxWidth: 220, zIndex: 1 }} content={<CashFlowTooltip currency={currency} />} cursor={{ stroke: 'var(--outline)', strokeDasharray: '3 3' }} />
            {SERIES.map((s) => (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={t(`cashFlow.${s.key}`)}
                stroke={s.color}
                strokeWidth={2}
                fill={s.color}
                fillOpacity={0.08}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface-container-lowest)' }}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {/* Legend below the plot, wrapping (PO #71). */}
      <ul className="flex flex-wrap gap-space-md text-label-sm text-on-surface-variant" aria-label={t('cashFlow.legend')}>
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
            {t(`cashFlow.${s.key}`)}
          </li>
        ))}
      </ul>
      {last && (
        <figcaption className="text-body-sm text-on-surface-variant">
          <Trans
            t={t}
            i18nKey="cashFlow.caption"
            values={{
              date: shortDayLabel(last.date),
              income: formatMoney(last.cumulativeIncome, { currency }),
              expenses: formatMoney(last.cumulativeExpenses, { currency }),
            }}
            components={{ amount: <span className="tabular text-on-surface" /> }}
          />
        </figcaption>
      )}
    </figure>
  );
}
