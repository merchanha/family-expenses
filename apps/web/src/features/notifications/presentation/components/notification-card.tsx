import { Bell, PieChart, PiggyBank, TrendingUp, type LucideIcon } from 'lucide-react';
import type { Notification, NotificationType } from '@tandem/shared';
import { notificationTone, relativeTime } from '@/features/notifications/domain/notification-display';
import { cn } from '@/lib/utils';

const TYPE_ICON: Partial<Record<NotificationType, LucideIcon>> = {
  BUDGET_THRESHOLD: PieChart,
  SPENDING_INCREASE: TrendingUp,
  GOAL_MILESTONE: PiggyBank,
};

interface NotificationCardProps {
  notification: Notification;
  timeZone: string;
  now?: Date;
  /** Marks it read and follows its deep link (the page decides). */
  onOpen: (notification: Notification) => void;
}

/**
 * One alert. Title and description are the server's stored snapshot, shown as-is (PO #29).
 * The whole card is one button; unread state has a dot plus screen-reader text.
 */
export function NotificationCard({ notification: n, timeZone, now, onOpen }: NotificationCardProps) {
  const tone = notificationTone(n);
  const Icon = TYPE_ICON[n.type] ?? Bell;
  return (
    <button
      type="button"
      onClick={() => onOpen(n)}
      className={cn(
        'flex w-full items-start gap-space-md rounded-lg border p-space-md text-left transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none md:p-space-lg',
        n.isRead
          ? 'border-hairline bg-surface-container-lowest hover:bg-surface-container-low'
          : 'border-secondary/30 bg-surface-container-lowest shadow-level-1 hover:bg-surface-container-low',
      )}
    >
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-base', tone.icon)}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-start justify-between gap-space-sm">
          <span className={cn('text-body-md text-on-surface', !n.isRead && 'font-semibold')}>
            {!n.isRead && <span className="sr-only">Unread: </span>}
            {n.title}
          </span>
          {!n.isRead && <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full bg-secondary" />}
        </span>
        <span className="flex flex-wrap items-center gap-space-sm text-label-sm text-on-surface-variant">
          <span className={cn('rounded-full px-2 py-0.5 font-medium', tone.tag)}>{tone.label}</span>
          <time dateTime={n.createdAt}>{relativeTime(n.createdAt, timeZone, now)}</time>
        </span>
        <span className="text-body-sm text-on-surface-variant">{n.description}</span>
      </span>
    </button>
  );
}
