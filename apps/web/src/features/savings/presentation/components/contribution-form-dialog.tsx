import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';
import { Check, PlusCircle } from 'lucide-react';
import { ApiErrorCode, GOAL_TEXT_MAX, type HouseholdMember, type SavingsContribution, type SavingsGoal } from '@tandem/shared';
import { FormAlert } from '@/components/form-alert';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { applyServerErrors } from '@/lib/form-errors';
import { localizedZodResolver } from '@/lib/form-resolver';
import { i18n } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { memberLabel } from '@/features/households';
import { useCreateContribution, useUpdateContribution } from '@/features/savings/application/use-contribution-mutations';
import {
  contributionFormDefaults,
  contributionFormSchema,
  type ContributionFormOutput,
  type ContributionFormValues,
} from '@/features/savings/domain/contribution-form';

const FIELDS = ['amount', 'contributionDate', 'contributorId', 'notes'] as const;

const SLOT_SELECTED = {
  PARTNER_1: 'border-partner-1 bg-partner-1-container text-on-partner-1-container',
  PARTNER_2: 'border-partner-2 bg-partner-2-container text-on-partner-2-container',
} as const;
const SLOT_DOT = { PARTNER_1: 'bg-partner-1', PARTNER_2: 'bg-partner-2' } as const;

/** "This goal is archived…" in the active language. */
export function archivedGoalMessage(): string {
  return i18n.t('savings:contribution.archived');
}

interface ContributionFormDialogProps {
  /** The goal receiving the contribution; null closes the dialog. */
  goal: SavingsGoal | null;
  /** The contribution being edited; null adds a new one. */
  contribution: SavingsContribution | null;
  members: HouseholdMember[];
  myUserId: string;
  /** `YYYY-MM-DD` in the household timezone: the default and the latest allowed date. */
  today: string;
  onOpenChange: (open: boolean) => void;
}

/**
 * Add / edit a contribution (FOR-82, #35/#42): amount, date (default today, never in the future),
 * contributed by (a household member, default me; there is no "Shared" contributor) and notes.
 * The API returns the updated goal; the page refetches instead of recomputing progress.
 */
export function ContributionFormDialog({ goal, contribution, members, myUserId, today, onOpenChange }: ContributionFormDialogProps) {
  const create = useCreateContribution();
  const update = useUpdateContribution();
  const { t } = useTranslation(['savings', 'common']);
  const [formError, setFormError] = useState<string | null>(null);
  const schema = useMemo(() => contributionFormSchema(today), [today]);
  const form = useForm<ContributionFormValues, unknown, ContributionFormOutput>({
    resolver: localizedZodResolver(schema),
    defaultValues: contributionFormDefaults(contribution, today, myUserId),
  });
  const { errors } = form.formState;
  const contributorId = useWatch({ control: form.control, name: 'contributorId' });
  const editing = contribution !== null;
  const pending = create.isPending || update.isPending;

  useEffect(() => {
    if (goal) {
      form.reset(contributionFormDefaults(contribution, today, myUserId));
      setFormError(null);
    }
  }, [goal, contribution, today, myUserId, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    if (!goal) return;
    setFormError(null);
    try {
      if (contribution) await update.mutateAsync({ goalId: goal.id, id: contribution.id, input: values });
      else await create.mutateAsync({ goalId: goal.id, input: values });
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === ApiErrorCode.CONTRIBUTION_DATE_IN_FUTURE) {
          form.setError('contributionDate', { type: 'server', message: t('contribution.futureDate') });
          return;
        }
        if (err.code === ApiErrorCode.CONTRIBUTOR_NOT_MEMBER) {
          form.setError('contributorId', { type: 'server', message: t('contribution.notMember') });
          return;
        }
        if (err.code === ApiErrorCode.SAVINGS_GOAL_ARCHIVED) {
          setFormError(archivedGoalMessage());
          return;
        }
      }
      setFormError(applyServerErrors(err, form.setError, FIELDS));
    }
  });

  return (
    <Dialog open={!!goal} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-lg gap-space-lg overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle>{editing ? t('contribution.editTitle') : t('contribution.addTitle')}</DialogTitle>
          <DialogDescription>
            {goal && (
              <Trans
                t={t}
                i18nKey="contribution.summary"
                values={{ name: goal.name, current: formatMoney(goal.currentAmount, { currency: goal.currency }), target: formatMoney(goal.targetAmount, { currency: goal.currency }) }}
                components={{ amount: <span className="tabular whitespace-nowrap" /> }}
              />
            )}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-space-lg">
          <FormAlert message={formError} />

          <div className="grid gap-space-md sm:grid-cols-2">
            <FormField label={t('contribution.amount')} error={errors.amount?.message} hint={t('contribution.amountHint')}>
              <Input inputMode="decimal" autoComplete="off" placeholder={t('contribution.amountPlaceholder')} className="tabular" {...form.register('amount')} />
            </FormField>
            <FormField label={t('contribution.date')} error={errors.contributionDate?.message}>
              <Input type="date" max={today} className="tabular" {...form.register('contributionDate')} />
            </FormField>
          </div>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-label-md text-on-surface">{t('contribution.contributedBy')}</legend>
            <div className="grid grid-cols-2 gap-space-sm">
              {members.map((m) => {
                const selected = contributorId === m.userId;
                return (
                  <label
                    key={m.userId}
                    className={cn(
                      'flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-md border-2 px-2 text-center text-label-md has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
                      selected ? SLOT_SELECTED[m.partnerSlot] : 'border-transparent bg-surface-container-low text-on-surface-variant hover:text-on-surface',
                    )}
                  >
                    <input type="radio" value={m.userId} className="sr-only" {...form.register('contributorId')} />
                    <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', SLOT_DOT[m.partnerSlot])} />
                    <span className="min-w-0 break-words">
                      {memberLabel(m)}
                      {m.userId === myUserId ? t('contribution.you') : ''}
                    </span>
                  </label>
                );
              })}
            </div>
            {errors.contributorId && <p className="text-body-sm text-danger-text">{errors.contributorId.message}</p>}
          </fieldset>

          <FormField label={t('contribution.notes')} error={errors.notes?.message}>
            <textarea
              rows={2}
              maxLength={GOAL_TEXT_MAX}
              className="w-full rounded-base border border-transparent bg-surface-container-low px-3 py-2 text-body-md text-on-surface outline-none placeholder:text-on-surface-variant/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
              {...form.register('notes')}
            />
          </FormField>

          <div className="-mx-space-lg -mb-space-lg flex flex-col-reverse gap-space-sm border-t border-hairline bg-surface-container-low px-space-lg py-space-md sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {editing ? <Check aria-hidden="true" /> : <PlusCircle aria-hidden="true" />}
              {pending ? t('common:actions.saving') : editing ? t('contribution.saveChanges') : t('contribution.add')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
