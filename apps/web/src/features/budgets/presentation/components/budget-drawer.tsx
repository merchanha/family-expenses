import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ApiErrorCode, type Envelope } from '@tandem/shared';
import { FormAlert } from '@/components/form-alert';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ApiError } from '@/lib/api';
import { actionErrorMessage, applyServerErrors } from '@/lib/form-errors';
import { localizedZodResolver } from '@/lib/form-resolver';
import { monthInText, type YearMonth } from '@/lib/month';
import { splitLabel } from '@/features/households';
import { useDeleteBudget, useUpsertBudget } from '@/features/budgets/application/use-budget-mutations';
import {
  budgetFormDefaults,
  budgetFormSchema,
  type BudgetFormOutput,
  type BudgetFormValues,
} from '@/features/budgets/domain/budget-form';

interface BudgetDrawerProps {
  /** The envelope being edited; null closes the drawer. */
  envelope: Envelope | null;
  month: YearMonth;
  defaultSplitPartner1Percent: number;
  onOpenChange(open: boolean): void;
}

/** Envelope edit drawer (FOR-59): monthly amount + optional split, or remove the budget. */
export function BudgetDrawer({ envelope, month, defaultSplitPartner1Percent, onOpenChange }: BudgetDrawerProps) {
  const upsert = useUpsertBudget();
  const remove = useDeleteBudget();
  const { t } = useTranslation(['budgets', 'common']);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const budget = envelope?.budget ?? null;
  const form = useForm<BudgetFormValues, unknown, BudgetFormOutput>({
    resolver: localizedZodResolver(budgetFormSchema),
    defaultValues: budgetFormDefaults(budget),
  });
  const { errors, isSubmitting } = form.formState;
  const splitMode = useWatch({ control: form.control, name: 'splitMode' });

  useEffect(() => {
    if (envelope) {
      form.reset(budgetFormDefaults(envelope.budget));
      setFormError(null);
      setConfirmRemove(false);
    }
  }, [envelope, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    if (!envelope) return;
    setFormError(null);
    try {
      await upsert.mutateAsync({ categoryId: envelope.category.id, year: month.year, month: month.month, ...values });
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === ApiErrorCode.CATEGORY_INACTIVE) {
        setFormError(t('drawer.inactive'));
        return;
      }
      setFormError(applyServerErrors(err, form.setError, ['amount', 'splitPartner1Percent']));
    }
  });

  const onRemove = async () => {
    if (!budget) return;
    setFormError(null);
    try {
      await remove.mutateAsync(budget.id);
      onOpenChange(false);
    } catch (err) {
      setFormError(actionErrorMessage(err));
    }
  };

  const name = envelope?.category.name ?? '';

  return (
    <Sheet open={!!envelope} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader className="p-space-lg pr-16">
          <SheetTitle className="font-headline text-headline-sm">{budget ? t('drawer.editTitle', { name }) : t('drawer.setTitle', { name })}</SheetTitle>
          <SheetDescription>
            {t('drawer.description', { month: monthInText(month) })}
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={onSubmit} noValidate className="flex flex-1 flex-col gap-space-lg px-space-lg">
          <FormAlert message={formError} />
          <FormField label={t('drawer.amount')} error={errors.amount?.message} hint={t('drawer.amountHint')}>
            <Input inputMode="decimal" autoComplete="off" placeholder={t('drawer.amountPlaceholder')} {...form.register('amount')} />
          </FormField>

          <fieldset className="flex flex-col gap-space-sm">
            <legend className="mb-1 text-label-md text-on-surface">{t('drawer.split')}</legend>
            <label className="flex min-h-10 pointer-coarse:min-h-11 cursor-pointer items-center gap-2 text-body-md text-on-surface">
              <input type="radio" value="DEFAULT" className="size-4 accent-secondary" {...form.register('splitMode')} />
              {t('drawer.householdDefault', { split: splitLabel(defaultSplitPartner1Percent) })}
            </label>
            <label className="flex min-h-10 pointer-coarse:min-h-11 cursor-pointer items-center gap-2 text-body-md text-on-surface">
              <input type="radio" value="CUSTOM" className="size-4 accent-secondary" {...form.register('splitMode')} />
              {t('drawer.custom')}
            </label>
            {splitMode === 'CUSTOM' && (
              <FormField
                label={t('drawer.partner1Share')}
                error={errors.splitPartner1Percent?.message}
                hint={t('drawer.partner1ShareHint')}
              >
                <Input inputMode="numeric" autoComplete="off" placeholder="50" {...form.register('splitPartner1Percent')} />
              </FormField>
            )}
          </fieldset>

          {/* SheetFooter is sticky (primitive); bleed to the sheet edges past the form padding. */}
          <SheetFooter className="-mx-space-lg gap-space-sm px-space-lg pt-space-md pb-[calc(var(--spacing-space-lg)+env(safe-area-inset-bottom))]">
            <Button type="submit" disabled={isSubmitting || upsert.isPending}>
              {upsert.isPending ? t('common:actions.saving') : budget ? t('drawer.save') : t('drawer.set')}
            </Button>
            {budget &&
              (confirmRemove ? (
                <div role="group" aria-label={t('drawer.confirmRemoval')} className="flex flex-col gap-space-sm rounded-md border border-negative-border bg-negative-container p-space-sm">
                  <p className="text-body-sm text-on-surface">{t('drawer.removeQuestion', { month: monthInText(month), name })}</p>
                  <div className="flex gap-space-sm">
                    <Button type="button" variant="destructive" onClick={onRemove} disabled={remove.isPending}>
                      {remove.isPending ? t('drawer.removing') : t('drawer.yesRemove')}
                    </Button>
                    <Button type="button" variant="secondary" onClick={() => setConfirmRemove(false)}>
                      {t('drawer.keep')}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button type="button" variant="ghost" className="text-danger-text" onClick={() => setConfirmRemove(true)}>
                  {t('drawer.remove')}
                </Button>
              ))}
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
