import { useId } from 'react';
import type { NotificationPreferences } from '@tandem/shared';
import { ErrorState, queryErrorMessage } from '@/components/error-state';
import { FormAlert } from '@/components/form-alert';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAlertPreferences } from '@/features/notifications/application/use-alert-preferences';
import { useUpdateAlertPreferences } from '@/features/notifications/application/use-update-alert-preferences';

const OPTIONS: { key: keyof NotificationPreferences; label: string; description: string }[] = [
  {
    key: 'budgetAlerts',
    label: 'Budget alerts',
    description: 'When a category reaches 80%, 90% or 100% of its monthly budget.',
  },
  {
    key: 'spendingIncreaseAlerts',
    label: 'Spending increase alerts',
    description: 'When spending is up significantly compared with the same days last month.',
  },
  {
    key: 'goalAlerts',
    label: 'Goal milestone alerts',
    description: 'When a savings goal reaches 25%, 50%, 75% or 100% of its target.',
  },
];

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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-space-lg">
        <DialogHeader>
          <DialogTitle>Alert Preferences</DialogTitle>
          <DialogDescription>
            These settings are just for you. Turning an alert off hides it from your list and badge; your partner still sees it.
          </DialogDescription>
        </DialogHeader>
        {preferences.isPending && (
          <div className="flex flex-col gap-space-sm" aria-label="Loading alert preferences">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        )}
        {preferences.isError && (
          <ErrorState error={preferences.error} onRetry={() => void preferences.refetch()} title="Couldn't load your preferences" />
        )}
        {current && (
          <div className="flex flex-col gap-space-sm">
            <FormAlert message={update.isError ? `Couldn't save your preferences. ${queryErrorMessage(update.error)}` : null} />
            {OPTIONS.map((option) => (
              <PreferenceSwitch
                key={option.key}
                label={option.label}
                description={option.description}
                checked={update.isPending && update.variables ? update.variables[option.key] : current[option.key]}
                disabled={update.isPending}
                onChange={(checked) => update.mutate({ ...current, [option.key]: checked })}
              />
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
