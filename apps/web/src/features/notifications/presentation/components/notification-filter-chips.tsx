import type { NotificationFilter } from '@tandem/shared';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

/** PO #30/#40: server-side filters, no per-chip counts. */
export const NOTIFICATION_FILTERS: NotificationFilter[] = ['ALL', 'UNREAD', 'BUDGET_THRESHOLD', 'SPENDING_INCREASE', 'GOAL_MILESTONE'];

interface NotificationFilterChipsProps {
  value: NotificationFilter;
  onChange: (filter: NotificationFilter) => void;
}

export function NotificationFilterChips({ value, onChange }: NotificationFilterChipsProps) {
  const { t } = useTranslation('notifications');
  return (
    <div role="group" aria-label={t('filters.label')} className="flex flex-wrap gap-space-xs">
      {NOTIFICATION_FILTERS.map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={value === f}
          onClick={() => onChange(f)}
          className={cn(
            'min-h-10 pointer-coarse:min-h-11 rounded-full border px-space-md text-label-md',
            value === f
              ? 'border-secondary bg-secondary-fixed text-on-secondary-fixed'
              : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low',
          )}
        >
          {t(`filters.${f}`)}
        </button>
      ))}
    </div>
  );
}
