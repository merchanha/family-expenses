import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ApiErrorCode, createCategorySchema, type Category, type TransactionType, type z } from '@tandem/shared';
import { FormAlert } from '@/components/form-alert';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { applyServerErrors } from '@/lib/form-errors';
import { localizedZodResolver } from '@/lib/form-resolver';
import { cn } from '@/lib/utils';
import { useCreateCategory, useUpdateCategory } from '@/features/categories/application/use-category-mutations';
import { CATEGORY_COLORS, CATEGORY_ICON_NAMES, CATEGORY_ICONS } from '@/features/categories/domain/category-icons';
import { typeLabel } from '@/features/categories/domain/category-display';

type CategoryForm = z.input<typeof createCategorySchema>;
const FIELDS = ['name', 'type', 'icon', 'color'] as const;

interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Edit this category; omit to create. */
  category?: Category | null;
  /** Initial type when creating. */
  defaultType?: TransactionType;
}

function defaults(category: Category | null | undefined, type: TransactionType): CategoryForm {
  return {
    name: category?.name ?? '',
    type: category?.type ?? type,
    icon: category?.icon ?? 'sell',
    color: category?.color ?? CATEGORY_COLORS[0],
  };
}

/** Create or edit a category (envelope). The type can't change after creation. */
export function CategoryFormDialog({ open, onOpenChange, category, defaultType = 'EXPENSE' }: CategoryFormDialogProps) {
  const editing = !!category;
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const { t } = useTranslation(['categories', 'common']);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CategoryForm>({
    resolver: localizedZodResolver(createCategorySchema),
    defaultValues: defaults(category, defaultType),
  });
  const { errors, isSubmitting } = form.formState;
  const [type, icon, color] = useWatch({ control: form.control, name: ['type', 'icon', 'color'] });

  useEffect(() => {
    if (open) {
      form.reset(defaults(category, defaultType));
      setFormError(null);
    }
  }, [open, category, defaultType, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (category) {
        await update.mutateAsync({
          id: category.id,
          input: { name: values.name, icon: values.icon ?? null, color: values.color ?? null },
        });
      } else {
        await create.mutateAsync(createCategorySchema.parse(values));
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.code === ApiErrorCode.CATEGORY_NAME_TAKEN)) {
        form.setError('name', {
          type: 'server',
          message: values.type === 'INCOME' ? t('form.nameTakenIncome') : t('form.nameTakenExpense'),
        });
        return;
      }
      setFormError(applyServerErrors(err, form.setError, FIELDS));
    }
  });

  const pending = isSubmitting || create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? t('form.editTitle') : t('form.newTitle')}</DialogTitle>
          <DialogDescription>
            {editing ? t('form.editDescription') : t('form.newDescription')}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-space-md">
          <FormAlert message={formError} />
          <FormField label={t('form.name')} error={errors.name?.message}>
            <Input autoComplete="off" maxLength={50} {...form.register('name')} />
          </FormField>

          <fieldset className="flex flex-col gap-1.5" disabled={editing}>
            <legend className="mb-1.5 text-label-md text-on-surface">{t('form.type')}</legend>
            <div className="grid grid-cols-2 gap-1 rounded-base bg-surface-container-low p-1">
              {(['EXPENSE', 'INCOME'] as const).map((option) => (
                <label
                  key={option}
                  className={cn(
                    'flex min-h-10 pointer-coarse:min-h-11 cursor-pointer items-center justify-center rounded-[6px] text-label-md has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
                    type === option ? 'bg-surface-container-lowest text-on-surface shadow-sm' : 'text-on-surface-variant',
                    editing && 'cursor-not-allowed opacity-70',
                  )}
                >
                  <input type="radio" value={option} className="sr-only" {...form.register('type')} />
                  {typeLabel(option)}
                </label>
              ))}
            </div>
            {editing && <p className="text-body-sm text-on-surface-variant">{t('form.typeLocked')}</p>}
          </fieldset>

          <fieldset>
            <legend className="mb-1.5 text-label-md text-on-surface">{t('form.icon')}</legend>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_ICON_NAMES.map((name) => {
                const Icon = CATEGORY_ICONS[name]!;
                const iconLabel = t(`icons.${name as keyof typeof CATEGORY_ICONS}` as 'icons.sell');
                return (
                  <label
                    key={name}
                    title={iconLabel}
                    className={cn(
                      'flex size-10 pointer-coarse:size-11 cursor-pointer items-center justify-center rounded-base border has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
                      icon === name
                        ? 'border-secondary bg-secondary-fixed text-on-secondary-fixed'
                        : 'border-transparent bg-surface-container-low text-on-surface-variant hover:text-on-surface',
                    )}
                  >
                    <input type="radio" value={name} aria-label={iconLabel} className="sr-only" {...form.register('icon')} />
                    <Icon className="size-5" aria-hidden="true" />
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-1.5 text-label-md text-on-surface">{t('form.color')}</legend>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLORS.map((hex) => (
                <label
                  key={hex}
                  className={cn(
                    'flex size-10 pointer-coarse:size-11 cursor-pointer items-center justify-center rounded-full border-2 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
                    color === hex ? 'border-on-surface' : 'border-transparent',
                  )}
                >
                  <input type="radio" value={hex} aria-label={t('form.colorAria', { hex })} className="sr-only" {...form.register('color')} />
                  {/* The swatch IS the stored hex value. */}
                  <span className="size-7 rounded-full" style={{ backgroundColor: hex }} aria-hidden="true" />
                </label>
              ))}
            </div>
          </fieldset>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? t('common:actions.saving') : editing ? t('form.saveChanges') : t('form.create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
