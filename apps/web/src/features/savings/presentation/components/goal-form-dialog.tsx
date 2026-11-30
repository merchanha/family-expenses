import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Check, PiggyBank } from 'lucide-react';
import { GOAL_NAME_MAX, GOAL_TEXT_MAX, type SavingsGoal } from '@tandem/shared';
import { FormAlert } from '@/components/form-alert';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { applyServerErrors } from '@/lib/form-errors';
import { localizedZodResolver } from '@/lib/form-resolver';
import { cn } from '@/lib/utils';
import { splitLabel } from '@/features/households';
import { useCreateSavingsGoal, useUpdateSavingsGoal } from '@/features/savings/application/use-goal-mutations';
import { addMonthsIso } from '@/features/savings/domain/goal-dates';
import { GOAL_NAME_PRESETS, goalFormDefaults, goalFormSchema, type GoalFormOutput, type GoalFormValues } from '@/features/savings/domain/goal-form';

const FIELDS = ['name', 'targetAmount', 'targetDate', 'description', 'splitPartner1Percent'] as const;

const chip = (selected: boolean) =>
  cn(
    'min-h-10 rounded-md px-space-sm text-label-md transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
    selected ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
  );

interface GoalFormDialogProps {
  open: boolean;
  /** The goal being edited; null creates a new one. */
  goal: SavingsGoal | null;
  /** `YYYY-MM-DD` in the household timezone (fills the 6 months / 1 year chips). */
  today: string;
  defaultSplitPartner1Percent: number;
  onOpenChange: (open: boolean) => void;
}

type DateChip = '6M' | '1Y' | 'CUSTOM';

/**
 * Create New Goal / Edit goal (FOR-81, #42). Presets only fill the name. No per-month amounts,
 * vaults, interest or automation (#43): the form holds exactly the fields the API stores.
 */
export function GoalFormDialog({ open, goal, today, defaultSplitPartner1Percent, onOpenChange }: GoalFormDialogProps) {
  const create = useCreateSavingsGoal();
  const update = useUpdateSavingsGoal();
  const { t } = useTranslation(['savings', 'common']);
  const presets = GOAL_NAME_PRESETS.map((key) => t(`form.presets.${key}`));
  const [formError, setFormError] = useState<string | null>(null);
  const [dateChip, setDateChip] = useState<DateChip>('CUSTOM');
  const form = useForm<GoalFormValues, unknown, GoalFormOutput>({
    resolver: localizedZodResolver(goalFormSchema),
    defaultValues: goalFormDefaults(goal),
  });
  const { errors } = form.formState;
  const [name, splitMode] = useWatch({ control: form.control, name: ['name', 'splitMode'] });
  const editing = goal !== null;
  const pending = create.isPending || update.isPending;

  useEffect(() => {
    if (open) {
      form.reset(goalFormDefaults(goal));
      setFormError(null);
      setDateChip('CUSTOM');
    }
  }, [open, goal, form]);

  const pickDate = (value: DateChip) => {
    setDateChip(value);
    if (value === 'CUSTOM') return;
    form.setValue('targetDate', addMonthsIso(today, value === '6M' ? 6 : 12), { shouldValidate: true, shouldDirty: true });
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (goal) await update.mutateAsync({ id: goal.id, input: values });
      else await create.mutateAsync(values);
      onOpenChange(false);
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, FIELDS));
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-xl gap-space-lg overflow-y-auto">
        <DialogHeader className="flex-row items-start gap-space-sm text-left">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-base bg-secondary-fixed text-on-secondary-fixed">
            <PiggyBank className="size-5" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1">
            <DialogTitle>{editing ? t('form.editTitle') : t('form.createTitle')}</DialogTitle>
            <DialogDescription>{t('form.description')}</DialogDescription>
          </div>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-space-lg">
          <FormAlert message={formError} />

          {!editing && (
            <fieldset className="flex flex-col gap-space-sm">
              <legend className="mb-1.5 text-label-sm text-on-surface-variant uppercase">{t('form.suggestions')}</legend>
              <div className="flex flex-wrap gap-space-xs">
                {presets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={name === preset}
                    className={chip(name === preset)}
                    onClick={() => form.setValue('name', preset, { shouldValidate: true, shouldDirty: true })}
                  >
                    {preset}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={!presets.some((p) => p === name)}
                  className={chip(!presets.some((p) => p === name))}
                  onClick={() => {
                    form.setValue('name', '', { shouldDirty: true });
                    form.setFocus('name');
                  }}
                >
                  {t('form.custom')}
                </button>
              </div>
            </fieldset>
          )}

          <div className="grid gap-space-md sm:grid-cols-[3fr_2fr]">
            <FormField label={t('form.name')} error={errors.name?.message}>
              <Input autoComplete="off" maxLength={GOAL_NAME_MAX} placeholder={t('form.namePlaceholder')} {...form.register('name')} />
            </FormField>
            <FormField label={t('form.targetAmount')} error={errors.targetAmount?.message} hint={t('form.targetAmountHint')}>
              <Input inputMode="decimal" autoComplete="off" placeholder={t('form.amountPlaceholder')} className="tabular" {...form.register('targetAmount')} />
            </FormField>
          </div>

          <fieldset className="flex flex-col gap-space-sm">
            <legend className="mb-1.5 text-label-md text-on-surface">{t('form.targetDate')}</legend>
            <div className="flex flex-wrap gap-space-xs">
              {(
                [
                  ['6M', t('form.sixMonths')],
                  ['1Y', t('form.oneYear')],
                  ['CUSTOM', t('form.custom')],
                ] as const
              ).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={dateChip === value} className={chip(dateChip === value)} onClick={() => pickDate(value)}>
                  {label}
                </button>
              ))}
            </div>
            <Input
              type="date"
              aria-label={t('form.targetDateAria')}
              className="tabular sm:max-w-56"
              aria-invalid={errors.targetDate ? true : undefined}
              {...form.register('targetDate', { onChange: () => setDateChip('CUSTOM') })}
            />
            {errors.targetDate && <p className="text-body-sm text-danger-text">{errors.targetDate.message}</p>}
          </fieldset>

          <FormField label={t('form.descriptionField')} error={errors.description?.message}>
            <textarea
              rows={2}
              maxLength={GOAL_TEXT_MAX}
              className="w-full rounded-base border border-transparent bg-surface-container-low px-3 py-2 text-body-md text-on-surface outline-none placeholder:text-on-surface-variant/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
              {...form.register('description')}
            />
          </FormField>

          <fieldset className="flex flex-col gap-space-sm">
            <legend className="mb-1 text-label-md text-on-surface">{t('form.split')}</legend>
            {(
              [
                ['DEFAULT', t('form.householdDefault', { split: splitLabel(defaultSplitPartner1Percent) })],
                ['EVEN', '50/50'],
                ['CUSTOM', t('form.customPercent')],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex min-h-10 cursor-pointer items-center gap-2 text-body-md text-on-surface">
                <input type="radio" value={value} className="size-4 accent-secondary" {...form.register('splitMode')} />
                {label}
              </label>
            ))}
            {splitMode === 'CUSTOM' && (
              <FormField
                label={t('form.partner1Share')}
                error={errors.splitPartner1Percent?.message}
                hint={t('form.partner1ShareHint')}
              >
                <Input inputMode="numeric" autoComplete="off" placeholder="60" className="sm:max-w-32" {...form.register('splitPartner1Percent')} />
              </FormField>
            )}
          </fieldset>

          <div className="-mx-space-lg -mb-space-lg flex flex-col-reverse gap-space-sm border-t border-hairline bg-surface-container-low px-space-lg py-space-md sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              <Check aria-hidden="true" />
              {pending ? t('common:actions.saving') : editing ? t('form.saveChanges') : t('form.create')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
