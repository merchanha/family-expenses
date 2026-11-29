import { useState } from 'react';
import { ChevronDown, Flag, Percent, PiggyBank, Plus, Target } from 'lucide-react';
import { ApiErrorCode, DEFAULT_TIMEZONE, type SavingsContribution, type SavingsGoal } from '@tandem/shared';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { FormAlert } from '@/components/form-alert';
import { KpiCard, KpiCardSkeleton } from '@/components/kpi-card';
import { MoneyAmount } from '@/components/money-amount';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { actionErrorMessage } from '@/lib/form-errors';
import { formatMoney, formatPercent } from '@/lib/money';
import { todayIso } from '@/lib/month';
import { memberBySlot, memberLabel, PARTNER_SLOT_LABEL, useCurrentHousehold } from '@/features/households';
import { useDeleteSavingsGoal, useSetGoalArchived } from '@/features/savings/application/use-goal-mutations';
import { useSavingsGoals } from '@/features/savings/application/use-savings-goals';
import { goalSections } from '@/features/savings/domain/goal-display';
import { ContributionFormDialog } from '@/features/savings/presentation/components/contribution-form-dialog';
import { ContributionsSheet } from '@/features/savings/presentation/components/contributions-sheet';
import { GoalCard, type GoalAction, type PartnerNames } from '@/features/savings/presentation/components/goal-card';
import { GoalFormDialog } from '@/features/savings/presentation/components/goal-form-dialog';

const GRID = 'grid gap-gutter sm:grid-cols-2 xl:grid-cols-3';

function PageSkeleton() {
  return (
    <>
      <div className="grid gap-gutter sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <KpiCardSkeleton key={i} />
        ))}
      </div>
      <div className={GRID} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-80 w-full rounded-lg" />
        ))}
      </div>
    </>
  );
}

/** Which goal (by id, so dialogs always show the latest server copy) and which contribution. */
interface ContributionTarget {
  goalId: string;
  contribution: SavingsContribution | null;
}

/**
 * Savings Goals (FOR-80, #41). Goals are household-wide and lifetime: the month picker and partner
 * filter don't apply. Every amount and % comes from the API; nothing here adds money up.
 */
export function SavingsGoalsPage() {
  const household = useCurrentHousehold();
  const query = useSavingsGoals();
  const archive = useSetGoalArchived();
  const remove = useDeleteSavingsGoal();
  const [goalForm, setGoalForm] = useState<{ goal: SavingsGoal | null } | null>(null);
  const [contributionTarget, setContributionTarget] = useState<ContributionTarget | null>(null);
  const [historyGoalId, setHistoryGoalId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SavingsGoal | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const data = household.data;
  const today = todayIso(data?.household.timezone ?? DEFAULT_TIMEZONE);
  const defaultSplit = data?.household.defaultSplitPartner1Percent ?? 50;
  const nameOf = (slot: 'PARTNER_1' | 'PARTNER_2') => {
    const m = data ? memberBySlot(data, slot) : undefined;
    return m ? memberLabel(m) : PARTNER_SLOT_LABEL[slot];
  };
  const names: PartnerNames = { PARTNER_1: nameOf('PARTNER_1'), PARTNER_2: nameOf('PARTNER_2') };

  const goals = query.data?.items ?? [];
  const byId = (id: string | null) => (id ? (goals.find((g) => g.id === id) ?? null) : null);
  const sections = goalSections(goals);

  const onAction = (action: GoalAction, goal: SavingsGoal) => {
    setNotice(null);
    switch (action) {
      case 'contribute':
        setContributionTarget({ goalId: goal.id, contribution: null });
        break;
      case 'edit':
        setGoalForm({ goal });
        break;
      case 'contributions':
        setHistoryGoalId(goal.id);
        break;
      case 'archive':
      case 'unarchive':
        archive.mutate({ id: goal.id, archived: action === 'archive' }, { onError: (err) => setNotice(actionErrorMessage(err)) });
        break;
      case 'delete':
        setDeleteError(null);
        setDeleting(goal);
        break;
    }
  };

  const confirmDelete = () => {
    if (!deleting) return;
    remove.mutate(deleting.id, {
      onSuccess: () => setDeleting(null),
      onError: (err) =>
        setDeleteError(
          err instanceof ApiError && err.code === ApiErrorCode.SAVINGS_GOAL_HAS_CONTRIBUTIONS
            ? 'This goal has contributions, so it can’t be deleted. Archive it instead.'
            : actionErrorMessage(err),
        ),
    });
  };

  const renderGrid = (items: SavingsGoal[]) => (
    <div className={GRID}>
      {items.map((goal) => (
        <GoalCard key={goal.id} goal={goal} names={names} defaultSplitPartner1Percent={defaultSplit} today={today} onAction={onAction} />
      ))}
    </div>
  );

  const create = (
    <Button onClick={() => setGoalForm({ goal: null })}>
      <Plus aria-hidden="true" />
      Create New Goal
    </Button>
  );

  const summary = query.data?.summary;

  return (
    <div className="flex flex-col gap-space-xl">
      <div className="flex flex-wrap items-end justify-between gap-space-md">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-lg-mobile text-on-surface md:text-headline-lg">Savings Goals</h2>
          <p className="text-body-md text-on-surface-variant">Shared goals for your household. Contributions are set aside, not spent.</p>
        </div>
        {create}
      </div>

      <FormAlert message={notice} />

      {query.isPending ? (
        <PageSkeleton />
      ) : query.isError && !query.data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} title="Couldn't load savings goals" />
      ) : goals.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title="No savings goals yet"
          description="Create a shared goal, then add contributions as you set money aside."
          action={create}
        />
      ) : (
        <>
          {summary && (
            <div className="grid gap-gutter sm:grid-cols-3">
              <KpiCard
                label="Total saved in goals"
                icon={PiggyBank}
                value={<MoneyAmount amount={summary.totalSaved} className="whitespace-normal" />}
                valueTitle={formatMoney(summary.totalSaved)}
                footer="Across active and completed goals"
              />
              <KpiCard
                label="Total target"
                icon={Target}
                value={<MoneyAmount amount={summary.totalTarget} className="whitespace-normal" />}
                valueTitle={formatMoney(summary.totalTarget)}
              />
              <KpiCard
                label="Overall progress"
                icon={Percent}
                value={
                  <span className={summary.progressPercent === null ? 'text-headline-md text-on-surface-variant' : 'tabular'}>
                    {formatPercent(summary.progressPercent)}
                  </span>
                }
                footer="Saved ÷ target, archived goals excluded"
              />
            </div>
          )}

          <section aria-labelledby="active-goals" className="flex flex-col gap-space-md">
            <h3 id="active-goals" className="flex items-center gap-space-sm font-headline text-headline-md text-on-surface">
              Active
              <span className="rounded-full bg-surface-container px-2 py-0.5 font-body text-label-sm text-on-surface-variant tabular">{sections.active.length}</span>
            </h3>
            {sections.active.length === 0 ? (
              <EmptyState icon={Flag} title="No active goals" description="Every goal is completed or archived. Start a new one when you're ready." action={create} />
            ) : (
              renderGrid(sections.active)
            )}
          </section>

          {sections.completed.length > 0 && (
            <section aria-labelledby="completed-goals" className="flex flex-col gap-space-md">
              <h3 id="completed-goals" className="flex items-center gap-space-sm font-headline text-headline-md text-on-surface">
                Completed
                <span className="rounded-full bg-positive-container px-2 py-0.5 font-body text-label-sm text-positive-text tabular">{sections.completed.length}</span>
              </h3>
              {renderGrid(sections.completed)}
            </section>
          )}

          {sections.archived.length > 0 && (
            <section aria-label="Archived goals" className="flex flex-col gap-space-md">
              <Button variant="ghost" className="self-start" aria-expanded={showArchived} onClick={() => setShowArchived((v) => !v)}>
                <ChevronDown aria-hidden="true" className={showArchived ? 'rotate-180 transition-transform' : 'transition-transform'} />
                {showArchived ? 'Hide archived' : `Show archived (${sections.archived.length})`}
              </Button>
              {showArchived && renderGrid(sections.archived)}
            </section>
          )}
        </>
      )}

      <GoalFormDialog
        open={goalForm !== null}
        goal={goalForm?.goal ?? null}
        today={today}
        defaultSplitPartner1Percent={defaultSplit}
        onOpenChange={(open) => !open && setGoalForm(null)}
      />

      <ContributionsSheet
        goal={byId(historyGoalId)}
        onOpenChange={(open) => !open && setHistoryGoalId(null)}
        onAdd={(goal) => setContributionTarget({ goalId: goal.id, contribution: null })}
        onEdit={(goal, contribution) => setContributionTarget({ goalId: goal.id, contribution })}
      />

      {data && (
        <ContributionFormDialog
          goal={byId(contributionTarget?.goalId ?? null)}
          contribution={contributionTarget?.contribution ?? null}
          members={data.members}
          myUserId={data.me.userId}
          today={today}
          onOpenChange={(open) => !open && setContributionTarget(null)}
        />
      )}

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete “{deleting?.name}”?</DialogTitle>
            <DialogDescription>This goal has no contributions. Deleting it can’t be undone.</DialogDescription>
          </DialogHeader>
          <FormAlert message={deleteError} />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Keep it
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={remove.isPending}>
              {remove.isPending ? 'Deleting…' : 'Delete goal'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
