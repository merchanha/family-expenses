import type { NotificationFilter } from '@tandem/shared';
import { cn } from '@/lib/utils';

/** PO #30/#40: server-side filters, no per-chip counts. */
export const NOTIFICATION_FILTERS: { value: NotificationFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'UNREAD', label: 'Unread' },
  { value: 'BUDGET_THRESHOLD', label: 'Budgets' },
  { value: 'SPENDING_INCREASE', label: 'Spending' },
  { value: 'GOAL_MILESTONE', label: 'Goals' },
];

interface NotificationFilterChipsProps {
  value: NotificationFilter;
  onChange: (filter: NotificationFilter) => void;
}

export function NotificationFilterChips({ value, onChange }: NotificationFilterChipsProps) {
  return (
    <div role="group" aria-label="Filter notifications" className="flex flex-wrap gap-space-xs">
      {NOTIFICATION_FILTERS.map((f) => (
        <button
          key={f.value}
          type="button"
          aria-pressed={value === f.value}
          onClick={() => onChange(f.value)}
          className={cn(
            'min-h-10 rounded-full border px-space-md text-label-md',
            value === f.value
              ? 'border-secondary bg-secondary-fixed text-on-secondary-fixed'
              : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low',
          )}
        >
          {f.label}
        </button>
      ))}
    </div>
  );
}
