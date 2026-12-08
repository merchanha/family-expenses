import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { UnreadBadge } from '@/features/notifications/presentation/components/unread-badge';
import { cn } from '@/lib/utils';

/** Header bell → /notifications, with my unread count (PO #30). */
export function NotificationsBell({ className }: { className?: string }) {
  const { t } = useTranslation('notifications');
  return (
    <Link
      to="/notifications"
      title={t('bell')}
      className={cn(
        'relative inline-flex size-10 shrink-0 pointer-coarse:size-11 items-center justify-center rounded-base text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-on-surface focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
        className,
      )}
    >
      <Bell className="size-5" aria-hidden="true" />
      <span className="sr-only">{t('bell')}</span>
      <UnreadBadge className="absolute -top-0.5 -right-0.5" />
    </Link>
  );
}
