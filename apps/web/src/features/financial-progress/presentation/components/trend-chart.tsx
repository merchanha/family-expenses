import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from 'recharts';
import type { TrendMonth } from '@tandem/shared';
import { useTranslation } from 'react-i18next';
import { moneyAxisWidth } from '@/lib/chart-axis';
import { formatMoney, formatMoneyCompact } from '@/lib/money';
import { monthLabel, shortMonthName } from '@/lib/month';

interface TrendChartProps {
  trend: TrendMonth[];
  currency: string;
}

interface Row {
  key: string;
  /** Axis tick: month only, so 6 ticks fit at 360px. */
  tick: string;
  /** Tooltip label, with "(to date)" for the partial month. */
  label: string;
  income: number;
  expenses: number;
  month: TrendMonth;
}

const SERIES = [
  { key: 'income', color: 'var(--chart-income)' },
  { key: 'expenses', color: 'var(--chart-expenses)' },
] as const;

const shortMonth = (m: TrendMonth) => shortMonthName(m.month);

/** Plot coordinate for an API decimal string (geometry only; labels use the string). */
const plot = (amount: string) => Number.parseFloat(amount) || 0;

function TrendTooltip({ active, payload, currency }: TooltipProps<number, string> & { currency: string }) {
  const { t } = useTranslation('progress');
  const row = active ? (payload?.[0]?.payload as Row | undefined) : undefined;
  if (!row) return null;
  return (
    <div className="max-w-[220px] rounded-md border border-hairline bg-surface-container-lowest px-space-sm py-space-xs text-body-sm break-words whitespace-normal shadow-level-2">
      <p className="text-label-sm text-on-surface-variant">{row.label}</p>
      <p className="tabular text-on-surface">{t('trend.tooltipIncome', { amount: formatMoney(row.month.income, { currency }) })}</p>
      <p className="tabular text-on-surface">{t('trend.tooltipExpenses', { amount: formatMoney(row.month.expenses, { currency }) })}</p>
      <p className="tabular text-on-surface">{t('trend.tooltipBuffer', { amount: formatMoney(row.month.netCashFlowBuffer, { currency }) })}</p>
    </div>
  );
}

/** Income vs expenses per month (decision #16). The in-progress month is marked "to date" and drawn lighter. */
export function TrendChart({ trend, currency }: TrendChartProps) {
  const { t } = useTranslation('progress');
  const rows: Row[] = trend.map((m) => ({
    key: `${m.year}-${m.month}`,
    tick: shortMonth(m),
    label: m.isPartial ? t('trend.toDate', { month: shortMonth(m) }) : shortMonth(m),
    income: plot(m.income),
    expenses: plot(m.expenses),
    month: m,
  }));
  const axisWidth = moneyAxisWidth(trend.flatMap((m) => [m.income, m.expenses]), currency);

  return (
    <figure className="flex flex-col gap-space-sm">
      {/* PO #71: fixed parent height (220 / 280px), never `aspect` alone. */}
      <div className="h-[220px] w-full md:h-[280px]" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--hairline)" />
            <XAxis dataKey="tick" interval="preserveStartEnd" minTickGap={8} tick={{ fontSize: 12, fill: 'var(--on-surface-variant)' }} tickLine={false} axisLine={{ stroke: 'var(--outline-variant)' }} />
            <YAxis
              tickFormatter={(v: number) => formatMoneyCompact(String(v), { currency })}
              tick={{ fontSize: 12, fill: 'var(--on-surface-variant)' }}
              tickLine={false}
              axisLine={false}
              width={axisWidth}
              tickCount={4}
            />
            <Tooltip allowEscapeViewBox={{ x: false, y: false }} wrapperStyle={{ maxWidth: 220, zIndex: 1 }} content={<TrendTooltip currency={currency} />} cursor={{ fill: 'var(--surface-container-low)' }} />
            {SERIES.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={t(`trend.${s.key}`)} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false}>
                {rows.map((r) => (
                  <Cell key={r.key} fillOpacity={r.month.isPartial ? 0.5 : 1} />
                ))}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Legend below the plot, wrapping (PO #71). */}
      <ul className="flex flex-wrap gap-space-md text-label-sm text-on-surface-variant" aria-label={t('trend.legend')}>
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden="true" />
            {t(`trend.${s.key}`)}
          </li>
        ))}
        {trend.some((m) => m.isPartial) && <li>{t('trend.partialLegend')}</li>}
      </ul>
      {/* Table view of the same series (screen readers; the chart itself is decorative). */}
      {/* sr-only on a wrapper: a <table> ignores the 1px width and would widen the page. */}
      <div className="sr-only">
      <table>
        <caption>{t('trend.caption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('trend.month')}</th>
            <th scope="col">{t('trend.income')}</th>
            <th scope="col">{t('trend.expenses')}</th>
            <th scope="col">{t('trend.bufferFull')}</th>
          </tr>
        </thead>
        <tbody>
          {trend.map((m) => (
            <tr key={`${m.year}-${m.month}`}>
              <th scope="row">
                {monthLabel(m)}
                {m.isPartial ? t('trend.toDateSuffix') : ''}
              </th>
              <td>{formatMoney(m.income, { currency })}</td>
              <td>{formatMoney(m.expenses, { currency })}</td>
              <td>{formatMoney(m.netCashFlowBuffer, { currency })}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  );
}
