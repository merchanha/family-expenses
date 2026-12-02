import { Archive, ArchiveRestore, CalendarClock, CheckCircle2, History, MoreHorizontal, Pencil, PiggyBank, PlusCircle, Trash2 } from 'lucide-react';
import type { SavingsGoal } from '@tandem/shared';
import { useTranslation } from 'react-i18next';
import { MoneyAmount } from '@/components/money-amount';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { formatPercent } from '@/lib/money';
import { cn } from '@/lib/utils';
import { goalSplitLabel, progressBarWidth } from '@/features/savings/domain/goal-display';
import { targetDateDisplay } from '@/features/savings/domain/goal-dates';

export interface PartnerNames {
  PARTNER_1: string;
  PARTNER_2: string;
}

export type GoalAction = 'contribute' | 'edit' | 'contributions' | 'archive' | 'unarchive' | 'delete';

interface GoalCardProps {
  goal: SavingsGoal;
  names: PartnerNames;
  defaultSplitPartner1Percent: number;
  /** `YYYY-MM-DD` in the household timezone, for the target-date line only. */
  today: string;
  onAction: (action: GoalAction, goal: SavingsGoal) => void;
}

/**
 * One savings goal (#41). Every amount and % is the API's (`progressPercent` may exceed 100; only the
 * bar is capped). The target line is calendar math only: no projection or pacing (#43).
 */
export function GoalCard({ goal, names, defaultSplitPartner1Percent, today, onAction }: GoalCardProps) {
  const completed = goal.status === 'COMPLETED';
  const archived = goal.status === 'ARCHIVED';
  const target = targetDateDisplay(goal.targetDate, today, completed);
  const canDelete = goal.contributionCount === 0;
  const { t } = useTranslation('savings');

  return (
    <article
      aria-label={goal.name}
      className={cn(
        'flex min-w-0 flex-col gap-space-md rounded-lg border bg-surface-container-lowest p-space-lg shadow-level-1',
        completed ? 'border-positive-border' : 'border-hairline',
        archived && 'opacity-80',
      )}
    >
      <header className="flex items-start gap-space-sm">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-base bg-surface-container-low text-on-surface-variant">
          <PiggyBank className="size-5" aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {/* Goal names may use 2 lines on the card; the full name is in `title` and the edit dialog (PO #74). */}
          <h3 title={goal.name} className="line-clamp-2 font-headline text-headline-sm break-words text-on-surface">{goal.name}</h3>
          {goal.description && <p className="text-body-sm break-words text-on-surface-variant">{goal.description}</p>}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('card.moreActions', { name: goal.name })} className="-mt-1 -mr-2 shrink-0">
              <MoreHorizontal className="size-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onAction('edit', goal)}>
              <Pencil aria-hidden="true" /> {t('card.edit')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAction('contributions', goal)}>
              <History aria-hidden="true" /> {t('card.contributions')}
            </DropdownMenuItem>
            {archived ? (
              <DropdownMenuItem onSelect={() => onAction('unarchive', goal)}>
                <ArchiveRestore aria-hidden="true" /> {t('card.unarchive')}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => onAction('archive', goal)}>
                <Archive aria-hidden="true" /> {t('card.archive')}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" disabled={!canDelete} onSelect={() => onAction('delete', goal)}>
              <Trash2 aria-hidden="true" />
              <span className="flex flex-col">
                {t('card.delete')}
                {!canDelete && <span className="text-body-sm text-on-surface-variant">{t('card.deleteDisabled')}</span>}
              </span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {(completed || archived) && (
        <span className="flex flex-wrap gap-space-xs">
          {completed && (
            <span className="inline-flex items-center gap-1 rounded-full bg-positive-container px-2 py-0.5 text-label-sm text-positive-text">
              <CheckCircle2 className="size-3.5" aria-hidden="true" /> {t('card.completed')}
            </span>
          )}
          {archived && <span className="rounded-full bg-surface-container px-2 py-0.5 text-label-sm text-on-surface-variant">{t('card.archived')}</span>}
        </span>
      )}

      <div className="flex flex-col gap-space-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-x-space-sm">
          {/* "of <target>" wraps as one unit under the saved amount on narrow cards (PO #74). */}
          <p className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-body-md text-on-surface-variant">
            <MoneyAmount amount={goal.currentAmount} currency={goal.currency} className="font-headline text-stat-md text-on-surface" />
            <span className="whitespace-nowrap">
              {t('card.of')} <MoneyAmount amount={goal.targetAmount} currency={goal.currency} />
            </span>
          </p>
          <span className={cn('text-label-md tabular', completed ? 'text-positive-text' : 'text-secondary')}>
            {formatPercent(goal.progressPercent)}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={t('card.progress', { name: goal.name })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressBarWidth(goal.progressPercent)}
          aria-valuetext={t('card.saved', { percent: formatPercent(goal.progressPercent) })}
          className="h-2 w-full overflow-hidden rounded-full bg-surface-container"
        >
          <div
            className={cn('h-full rounded-full', completed ? 'bg-positive' : 'bg-secondary')}
            style={{ width: `${progressBarWidth(goal.progressPercent)}%` }}
          />
        </div>
      </div>

      <dl className="flex flex-col gap-1 text-body-sm" aria-label={t('card.contributedSoFar')}>
        {(['PARTNER_1', 'PARTNER_2'] as const).map((slot) => (
          <div key={slot} className="flex items-center justify-between gap-space-sm">
            <dt className="flex min-w-0 items-center gap-1.5 text-on-surface-variant">
              <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', slot === 'PARTNER_1' ? 'bg-partner-1' : 'bg-partner-2')} />
              <span title={names[slot]} className="truncate">{names[slot]}</span>
            </dt>
            <dd>
              <MoneyAmount amount={goal.contributedByPartner[slot]} currency={goal.currency} className="text-on-surface" />
            </dd>
          </div>
        ))}
      </dl>

      <dl className="flex flex-col gap-1 rounded-base bg-surface-container-low p-space-sm text-body-sm">
        <div className="flex justify-between gap-space-sm">
          <dt className="text-on-surface-variant">{t('card.remaining')}</dt>
          <dd>
            <MoneyAmount amount={goal.remainingAmount} currency={goal.currency} className="text-on-surface" />
          </dd>
        </div>
        <div className="flex justify-between gap-space-sm">
          <dt className="text-on-surface-variant">{t('card.plannedSplit')}</dt>
          <dd className="text-on-surface">{goalSplitLabel(goal.splitPartner1Percent, defaultSplitPartner1Percent)}</dd>
        </div>
        {target && (
          <div className={cn('flex items-center gap-1.5', target.passed ? 'text-warning-text' : 'text-on-surface-variant')}>
            <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{target.label}</span>
          </div>
        )}
      </dl>

      {!archived && (
        <Button className="mt-auto" onClick={() => onAction('contribute', goal)}>
          <PlusCircle aria-hidden="true" />
          {t('card.addContribution')}
        </Button>
      )}
    </article>
  );
}
