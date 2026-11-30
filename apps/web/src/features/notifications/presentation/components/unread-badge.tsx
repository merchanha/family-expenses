import { useTranslation } from 'react-i18next';
import { useUnreadCount } from '@/features/notifications/application/use-unread-count';
import { unreadBadgeLabel } from '@/features/notifications/domain/notification-display';
import { cn } from '@/lib/utils';

/**
 * My unread count as a small rose pill ("99+" cap), for links to /notifications. Hidden at zero,
 * while loading and on error: the badge is a hint, and the page has its own error state.
 * Screen readers get "(3 unread)", so the owning link reads "Notifications (3 unread)".
 */
export function UnreadBadge({ className }: { className?: string }) {
  const { data: count } = useUnreadCount();
  const { t } = useTranslation('notifications');
  const label = unreadBadgeLabel(count);
  if (!label) return null;
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger-text px-1.5 text-[11px] font-semibold leading-none text-on-error',
          className,
        )}
      >
        {label}
      </span>
      <span className="sr-only">{t('unread', { label })}</span>
    </>
  );
}
