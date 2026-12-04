import { useEffect, useState } from 'react';
import { History, Pencil, PlusCircle, Trash2 } from 'lucide-react';
import { ApiErrorCode, type SavingsContribution, type SavingsGoal } from '@tandem/shared';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { FormAlert } from '@/components/form-alert';
import { MoneyAmount } from '@/components/money-amount';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { actionErrorMessage } from '@/lib/form-errors';
import { formatCalendarDate } from '@/lib/month';
import { cn } from '@/lib/utils';
import { useDeleteContribution } from '@/features/savings/application/use-contribution-mutations';
import { useContributions } from '@/features/savings/application/use-contributions';
import { archivedGoalMessage } from '@/features/savings/presentation/components/contribution-form-dialog';

const SLOT_DOT = { PARTNER_1: 'bg-partner-1', PARTNER_2: 'bg-partner-2' } as const;

interface ContributionsSheetProps {
  /** The goal whose history is shown; null closes the sheet. */
  goal: SavingsGoal | null;
  onOpenChange: (open: boolean) => void;
  onAdd: (goal: SavingsGoal) => void;
  onEdit: (goal: SavingsGoal, contribution: SavingsContribution) => void;
}

/**
 * Contribution history of one goal (FOR-82, #42): date, contributor, amount and notes, newest first,
 * with edit and delete (delete asks first). Archived goals are read-only (#34/#35).
 */
export function ContributionsSheet({ goal, onOpenChange, onAdd, onEdit }: ContributionsSheetProps) {
  const query = useContributions(goal?.id ?? null);
  const remove = useDeleteContribution();
  const { t } = useTranslation('savings');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const readOnly = goal?.status === 'ARCHIVED';

  useEffect(() => {
    setConfirmId(null);
    setError(null);
  }, [goal?.id]);

  const onDelete = (c: SavingsContribution) => {
    if (!goal) return;
    setError(null);
    remove.mutate(
      { goalId: goal.id, id: c.id },
      {
        onSuccess: () => setConfirmId(null),
        onError: (err) =>
          setError(err instanceof ApiError && err.code === ApiErrorCode.SAVINGS_GOAL_ARCHIVED ? archivedGoalMessage() : actionErrorMessage(err)),
      },
    );
  };

  const items = query.data?.items ?? [];

  return (
    <Sheet open={!!goal} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader className="p-space-lg pr-16">
          <SheetTitle className="font-headline text-headline-sm">{t('history.title', { name: goal?.name })}</SheetTitle>
          <SheetDescription>
            {readOnly ? t('history.readOnly') : t('history.description')}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-space-md px-space-lg pb-space-lg">
          {goal && !readOnly && (
            <Button onClick={() => onAdd(goal)}>
              <PlusCircle aria-hidden="true" />
              {t('history.add')}
            </Button>
          )}
          <FormAlert message={error} />

          {query.isPending ? (
            <div className="flex flex-col gap-space-sm" aria-label={t('history.loading')}>
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : query.isError ? (
            <ErrorState error={query.error} onRetry={() => void query.refetch()} title={t('history.loadError')} />
          ) : items.length === 0 ? (
            <EmptyState icon={History} title={t('history.empty')} description={t('history.emptyHint')} />
          ) : (
            <ul className="flex flex-col gap-space-sm" aria-label={t('history.list')}>
              {items.map((c) => (
                <li key={c.id} className="flex flex-col gap-space-xs rounded-md border border-hairline bg-surface-container-lowest p-space-sm">
                  <div className="flex items-start justify-between gap-space-sm">
                    <div className="flex min-w-0 flex-col">
                      <MoneyAmount amount={c.amount} currency={goal?.currency} className="text-body-md font-semibold text-on-surface" />
                      <span className="flex flex-wrap items-center gap-x-1.5 text-body-sm text-on-surface-variant">
                        <time dateTime={c.contributionDate}>{formatCalendarDate(c.contributionDate)}</time>
                        <span aria-hidden="true">·</span>
                        <span className="flex items-center gap-1">
                          {c.contributor.partnerSlot && (
                            <span aria-hidden="true" className={cn('size-2 rounded-full', SLOT_DOT[c.contributor.partnerSlot])} />
                          )}
                          {c.contributor.displayName}
                        </span>
                      </span>
                    </div>
                    {!readOnly && goal && (
                      <div className="flex shrink-0">
                        <Button variant="ghost" size="icon" aria-label={t('history.editAria', { date: formatCalendarDate(c.contributionDate) })} onClick={() => onEdit(goal, c)}>
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-danger-text"
                          aria-label={t('history.deleteAria', { date: formatCalendarDate(c.contributionDate) })}
                          onClick={() => setConfirmId(c.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                  {c.notes && <p className="text-body-sm break-words text-on-surface-variant">{c.notes}</p>}
                  {confirmId === c.id && (
                    <div role="group" aria-label={t('history.confirm')} className="flex flex-col gap-space-sm rounded-md border border-negative-border bg-negative-container p-space-sm">
                      <p className="text-body-sm text-on-surface">{t('history.confirmQuestion')}</p>
                      <div className="flex gap-space-sm">
                        <Button type="button" variant="destructive" onClick={() => onDelete(c)} disabled={remove.isPending}>
                          {remove.isPending ? t('history.deleting') : t('history.yesDelete')}
                        </Button>
                        <Button type="button" variant="secondary" onClick={() => setConfirmId(null)}>
                          {t('history.keep')}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
