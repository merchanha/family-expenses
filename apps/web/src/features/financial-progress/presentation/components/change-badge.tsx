import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/lib/i18n';
import { formatPercent } from '@/lib/money';
import { cn } from '@/lib/utils';
import { changeTone, directionOf, unsigned, type Direction } from '@/features/financial-progress/domain/progress-display';

const SIGN: Record<Direction, string> = { up: '+', down: '−', flat: '' };
const ICON = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus };
const TONE = {
  positive: 'bg-positive-container text-positive-text',
  negative: 'bg-negative-container text-danger-text',
  neutral: 'bg-surface-container text-on-surface-variant',
};

/** "+18,10 %" / "+18.10%" from an API percent string ("18.10"). */
export function signedPercent(value: string): string {
  return `${SIGN[directionOf(value)]}${formatPercent(unsigned(value))}`;
}

/** "+2,30 p. p." / "+2.30 pp" — percentage-point delta for the savings rate. */
export function signedPoints(value: string): string {
  const number = formatPercent(unsigned(value)).replace(/\s?%$/, '');
  return `${SIGN[directionOf(value)]}${i18n.t('progress:points', { value: number })}`;
}

interface ChangeBadgeProps {
  /** API signed value that sets the direction (percent, points or amount). */
  value: string | null;
  /** Text to show (already formatted). */
  label: string;
  /** More is better (income, buffer, savings rate) or worse (spending). */
  higherIsBetter: boolean;
  className?: string;
}

/** Change pill: arrow + signed text + color — the direction never relies on color alone. */
export function ChangeBadge({ value, label, higherIsBetter, className }: ChangeBadgeProps) {
  const { t } = useTranslation('progress');
  if (value === null) {
    return <span className={cn('rounded-full px-2 py-0.5 text-label-sm', TONE.neutral, className)}>{label}</span>;
  }
  const direction = directionOf(value);
  const Icon = ICON[direction];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-label-sm tabular whitespace-nowrap',
        TONE[changeTone(direction, higherIsBetter)],
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {direction === 'up' ? <span className="sr-only">{t('up')}</span> : direction === 'down' ? <span className="sr-only">{t('down')}</span> : null}
      <span>{label}</span>
    </span>
  );
}
