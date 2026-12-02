import { useTranslation } from 'react-i18next';
import { NavLink, useSearchParams } from 'react-router-dom';
import { NAV_ITEMS } from '@/app/nav';
import { useAiEnabled } from '@/features/ai-insights';
import { UnreadBadge } from '@/features/notifications';
import { cn } from '@/lib/utils';

/** Chrome-level view state that follows the user between pages. */
const KEPT_PARAMS = ['month', 'partner'] as const;

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const [params] = useSearchParams();
  const aiEnabled = useAiEnabled();
  const { t } = useTranslation();
  const kept = new URLSearchParams();
  for (const key of KEPT_PARAMS) {
    const value = params.get(key);
    if (value) kept.set(key, value);
  }
  const search = kept.toString() ? `?${kept.toString()}` : '';
  return (
    <nav aria-label={t('nav.main')} className="flex flex-col gap-1 px-space-md py-space-sm">
      {NAV_ITEMS.filter((item) => !item.requiresAi || aiEnabled).map(({ to, label, icon: Icon, badge, unreadCount }) => (
        <NavLink
          key={to}
          to={{ pathname: to, search }}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex min-h-10 pointer-coarse:min-h-11 items-center justify-between rounded-base px-space-md py-2.5 text-label-md transition-colors',
              isActive
                ? 'bg-surface-container font-semibold text-on-surface'
                : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
            )
          }
        >
          <span className="flex items-center gap-space-md">
            <Icon className={cn('size-5', badge && 'text-secondary')} aria-hidden="true" />
            {t(`nav.${label}`)}
          </span>
          {badge && (
            <span className="rounded-full bg-secondary-fixed px-1.5 py-0.5 text-[10px] font-semibold text-on-secondary-fixed">
              {t(`nav.${badge}`)}
            </span>
          )}
          {unreadCount && <UnreadBadge />}
        </NavLink>
      ))}
    </nav>
  );
}
