import { useState } from 'react';
import type { Category } from '@tandem/shared';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '@/components/form-alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { actionErrorMessage } from '@/lib/form-errors';
import { useDeleteCategory } from '@/features/categories/application/use-category-mutations';

interface RemoveCategoryDialogProps {
  category: Category | null;
  onOpenChange(open: boolean): void;
}

/**
 * A category used by any transaction is deactivated, never deleted (BUSINESS_RULES §3);
 * the API decides, and the copy says which will happen.
 */
export function RemoveCategoryDialog({ category, onOpenChange }: RemoveCategoryDialogProps) {
  const remove = useDeleteCategory();
  const { t } = useTranslation(['categories', 'common']);
  const [error, setError] = useState<string | null>(null);
  const used = (category?.transactionCount ?? 0) > 0;

  const confirm = async () => {
    if (!category) return;
    setError(null);
    try {
      await remove.mutateAsync(category.id);
      onOpenChange(false);
    } catch (err) {
      setError(actionErrorMessage(err));
    }
  };

  return (
    <Dialog
      open={!!category}
      onOpenChange={(open) => {
        if (!open) setError(null);
        onOpenChange(open);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{used ? t('remove.deactivateTitle', { name: category?.name }) : t('remove.deleteTitle', { name: category?.name })}</DialogTitle>
          <DialogDescription>
            {used ? t('remove.deactivateDescription') : t('remove.deleteDescription')}
          </DialogDescription>
        </DialogHeader>
        <FormAlert message={error} />
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="destructive" onClick={confirm} disabled={remove.isPending}>
            {remove.isPending ? t('remove.working') : used ? t('remove.deactivate') : t('remove.delete')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
