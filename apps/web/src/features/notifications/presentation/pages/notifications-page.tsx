import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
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
import { dayGroupLabel, groupByDay, notificationLink } from '@/features/notifications/domain/notification-display';
import { AlertPreferencesDialog } from '@/features/notifications/presentation/components/alert-preferences-dialog';
import { NotificationCard } from '@/features/notifications/presentation/components/notification-card';
import { NotificationFilterChips } from '@/features/notifications/presentation/components/notification-filter-chips';

/** The preference that hides a filter's alerts, if any (PO #27). */
const FILTER_PREFERENCE: Partial<Record<NotificationFilter, keyof NotificationPreferences>> = {
  BUDGET_THRESHOLD: 'budgetAlerts',
  SPENDING_INCREASE: 'spendingIncreaseAlerts',
  GOAL_MILESTONE: 'goalAlerts',
};

function ListSkeleton() {
  const { t } = useTranslation('notifications');
  return (
    <div className="flex flex-col gap-space-sm" aria-label={t('loading')}>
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
  const { t } = useTranslation(['notifications', 'common']);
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
  const hiddenByPreference = hiddenBy && preferences && !preferences[hiddenBy] ? hiddenBy : null;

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
            {t('markAll')}
          </Button>
          <Button variant="secondary" onClick={() => setPreferencesOpen(true)}>
            <SlidersHorizontal aria-hidden="true" />
            {t('preferences.open')}
          </Button>
        </div>
      </div>

      <FormAlert message={markAll.isError ? t('markAllError', { reason: queryErrorMessage(markAll.error) }) : null} />

      {list.isPending && <ListSkeleton />}
      {list.isError && !list.data && (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} title={t('loadError')} />
      )}
      {list.data && items.length === 0 && (
        <EmptyState
          icon={Bell}
          title={hiddenByPreference ? t('turnedOff', { label: t(`preferences.${hiddenByPreference}`) }) : t(`empty.${filter}.title`)}
          description={hiddenByPreference ? t('turnedOffHint') : t(`empty.${filter}.description`)}
          action={
            hiddenByPreference && (
              <Button variant="secondary" onClick={() => setPreferencesOpen(true)}>
                {t('preferences.open')}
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
                {dayGroupLabel(group)}
                <span className="rounded-full bg-surface-container px-2 py-0.5 text-label-sm font-medium text-on-surface-variant">
                  {t('alerts', { count: groupItems.length })}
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
            <FormAlert message={t('loadMoreError', { reason: queryErrorMessage(list.error) })} />
          )}
          {list.hasNextPage && (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                {list.isFetchingNextPage ? t('common:loading') : t('common:loadMore')}
              </Button>
            </div>
          )}
        </div>
      )}

      <AlertPreferencesDialog open={preferencesOpen} onOpenChange={setPreferencesOpen} />
    </div>
  );
}
