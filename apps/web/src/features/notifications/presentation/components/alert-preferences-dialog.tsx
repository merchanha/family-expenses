import { useId } from 'react';
import type { NotificationPreferences } from '@tandem/shared';
import { useTranslation } from 'react-i18next';
import { ErrorState, queryErrorMessage } from '@/components/error-state';
import { FormAlert } from '@/components/form-alert';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAlertPreferences } from '@/features/notifications/application/use-alert-preferences';
import { useUpdateAlertPreferences } from '@/features/notifications/application/use-update-alert-preferences';

const OPTIONS: (keyof NotificationPreferences)[] = ['budgetAlerts', 'spendingIncreaseAlerts', 'goalAlerts'];

function PreferenceSwitch({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-space-md rounded-base border border-hairline p-space-md">
      <div className="flex flex-col gap-1">
        <Label htmlFor={id} className="text-body-md font-semibold text-on-surface">
          {label}
        </Label>
        <p id={`${id}-description`} className="text-body-sm text-on-surface-variant">
          {description}
        </p>
      </div>
      <Switch id={id} aria-describedby={`${id}-description`} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

interface AlertPreferencesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * My alert switches (PO #27). Off hides that type from my list and badge only; it doesn't stop
 * alerts being created, so my partner still gets them and turning it back on shows past alerts.
 */
export function AlertPreferencesDialog({ open, onOpenChange }: AlertPreferencesDialogProps) {
  const preferences = useAlertPreferences();
  const update = useUpdateAlertPreferences();
  const current = preferences.data;
  const { t } = useTranslation('notifications');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-space-lg">
        <DialogHeader>
          <DialogTitle>{t('preferences.title')}</DialogTitle>
          <DialogDescription>
            {t('preferences.description')}
          </DialogDescription>
        </DialogHeader>
        {preferences.isPending && (
          <div className="flex flex-col gap-space-sm" aria-label={t('preferences.loading')}>
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        )}
        {preferences.isError && (
          <ErrorState error={preferences.error} onRetry={() => void preferences.refetch()} title={t('preferences.loadError')} />
        )}
        {current && (
          <div className="flex flex-col gap-space-sm">
            <FormAlert message={update.isError ? t('preferences.saveError', { reason: queryErrorMessage(update.error) }) : null} />
            {OPTIONS.map((key) => (
              <PreferenceSwitch
                key={key}
                label={t(`preferences.${key}`)}
                description={t(`preferences.${key}Description`)}
                checked={update.isPending && update.variables ? update.variables[key] : current[key]}
                disabled={update.isPending}
                onChange={(checked) => update.mutate({ ...current, [key]: checked })}
              />
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
