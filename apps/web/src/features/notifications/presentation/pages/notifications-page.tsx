import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, SlidersHorizontal } from 'lucide-react';
import { DEFAULT_TIMEZONE, type Notification, type NotificationFilter, type NotificationPreferences } from '@tandem/shared';
import { EmptyState } from '@/components/empty-state';
import { ErrorState, queryErrorMessage } from '@/components/error-state';
import { FormAlert } from '@/components/form-alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentHousehold } from '@/features/households';
import { useAlertPreferences } from '@/features/notifications/application/use-alert-preferences';
import { useMarkAllNotificationsRead } from '@/features/notifications/application/use-mark-all-notifications-read';
import { useMarkNotificationRead } from '@/features/notifications/application/use-mark-notification-read';
import { useNotificationFilter } from '@/features/notifications/application/use-notification-filter';
import { useNotifications } from '@/features/notifications/application/use-notifications';
import { useUnreadCount } from '@/features/notifications/application/use-unread-count';
import { DAY_GROUP_LABEL, groupByDay, notificationLink } from '@/features/notifications/domain/notification-display';
import { AlertPreferencesDialog } from '@/features/notifications/presentation/components/alert-preferences-dialog';
import { NotificationCard } from '@/features/notifications/presentation/components/notification-card';
import { NotificationFilterChips } from '@/features/notifications/presentation/components/notification-filter-chips';

const EMPTY: Record<NotificationFilter, { title: string; description: string }> = {
  ALL: {
    title: 'No notifications yet',
    description: 'Budget, spending and goal alerts for your Shared Space will show up here.',
  },
  UNREAD: { title: "You're all caught up", description: 'There are no unread notifications.' },
  BUDGET_THRESHOLD: {
    title: 'No budget alerts',
    description: 'You get one when a category reaches 80%, 90% or 100% of its monthly budget.',
  },
  SPENDING_INCREASE: {
    title: 'No spending alerts',
    description: 'You get one when spending is up significantly compared with the same days last month.',
  },
  GOAL_MILESTONE: {
    title: 'No goal milestones',
    description: 'You get one when a savings goal reaches 25%, 50%, 75% or 100% of its target.',
  },
};

/** The preference that hides a filter's alerts, if any (PO #27). */
const FILTER_PREFERENCE: Partial<Record<NotificationFilter, { key: keyof NotificationPreferences; label: string }>> = {
  BUDGET_THRESHOLD: { key: 'budgetAlerts', label: 'Budget alerts' },
  SPENDING_INCREASE: { key: 'spendingIncreaseAlerts', label: 'Spending increase alerts' },
  GOAL_MILESTONE: { key: 'goalAlerts', label: 'Goal milestone alerts' },
};

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-space-sm" aria-label="Loading notifications">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-24 w-full" />
      ))}
    </div>
  );
}

/** Notifications & Alerts center (FOR-69/70/71, PO #30). */
export function NotificationsPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useNotificationFilter();
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const { data: household } = useCurrentHousehold();
  const timeZone = household?.household.timezone ?? DEFAULT_TIMEZONE;

  const list = useNotifications(filter);
  const { data: unread } = useUnreadCount();
  const { data: preferences } = useAlertPreferences();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const now = new Date();
  const hiddenBy = FILTER_PREFERENCE[filter];
  const hiddenByPreference = hiddenBy && preferences && !preferences[hiddenBy.key] ? hiddenBy : null;

  const open = (n: Notification) => {
    if (!n.isRead) markRead.mutate(n.id);
    const to = notificationLink(n);
    if (to) navigate(to);
  };

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="flex flex-col gap-space-md md:flex-row md:items-center md:justify-between">
        <NotificationFilterChips value={filter} onChange={setFilter} />
        <div className="flex flex-wrap gap-space-sm">
          <Button
            variant="secondary"
            onClick={() => markAll.mutate()}
            disabled={!unread || markAll.isPending}
          >
            <CheckCheck aria-hidden="true" />
            Mark all as read
          </Button>
          <Button variant="secondary" onClick={() => setPreferencesOpen(true)}>
            <SlidersHorizontal aria-hidden="true" />
            Alert Preferences
          </Button>
        </div>
      </div>

      <FormAlert message={markAll.isError ? `Couldn't mark everything as read. ${queryErrorMessage(markAll.error)}` : null} />

      {list.isPending && <ListSkeleton />}
      {list.isError && !list.data && (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} title="Couldn't load notifications" />
      )}
      {list.data && items.length === 0 && (
        <EmptyState
          icon={Bell}
          title={hiddenByPreference ? `${hiddenByPreference.label} are turned off` : EMPTY[filter].title}
          description={
            hiddenByPreference
              ? 'Turn them back on in Alert Preferences to see them here, including past alerts.'
              : EMPTY[filter].description
          }
          action={
            hiddenByPreference && (
              <Button variant="secondary" onClick={() => setPreferencesOpen(true)}>
                Alert Preferences
              </Button>
            )
          }
        />
      )}
      {items.length > 0 && (
        <div className="flex flex-col gap-space-lg">
          {groupByDay(items, timeZone, now).map(({ group, items: groupItems }) => (
            <section key={group} aria-labelledby={`notifications-${group}`} className="flex flex-col gap-space-sm">
              <h2 id={`notifications-${group}`} className="flex items-center gap-space-sm text-label-md font-semibold text-on-surface">
                {DAY_GROUP_LABEL[group]}
                <span className="rounded-full bg-surface-container px-2 py-0.5 text-label-sm font-medium text-on-surface-variant">
                  {groupItems.length} {groupItems.length === 1 ? 'alert' : 'alerts'}
                </span>
              </h2>
              <ul className="flex flex-col gap-space-sm">
                {groupItems.map((n) => (
                  <li key={n.id}>
                    <NotificationCard notification={n} timeZone={timeZone} now={now} onOpen={open} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {list.isFetchNextPageError && (
            <FormAlert message={`Couldn't load more notifications. ${queryErrorMessage(list.error)}`} />
          )}
          {list.hasNextPage && (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                {list.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          )}
        </div>
      )}

      <AlertPreferencesDialog open={preferencesOpen} onOpenChange={setPreferencesOpen} />
    </div>
  );
}
