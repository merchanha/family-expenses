import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';
import { NAV_ITEMS } from '@/app/nav';
import { AppHeader } from '@/components/layout/app-header';
import { FlashNotice } from '@/components/layout/flash-notice';
import { NewExpenseFab } from '@/components/layout/new-expense-fab';
import { PageFallback } from '@/components/layout/page-fallback';
import { Sidebar } from '@/components/layout/sidebar';
import { TransactionDialogProvider } from '@/features/transactions';

/**
 * Authenticated layout: sidebar + header chrome + routed page (guarded by RequireAuth in routes).
 * Hosts the one Add/Edit Transaction modal (sidebar CTA, floating pill below lg, pages, ⌘K / Ctrl+K).
 */
export function AppLayout() {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const current = NAV_ITEMS.find((i) => pathname === i.to || pathname.startsWith(`${i.to}/`));
  return (
    <TransactionDialogProvider>
      <div className="min-h-dvh bg-surface">
        <Sidebar />
        <div className="flex min-h-dvh flex-col lg:pl-72">
          <AppHeader title={current ? t(`nav.${current.title}`) : t('brand')} monthScoped={current?.monthScoped ?? false} />
          <main className="mx-auto w-full max-w-[1200px] flex-1 px-margin py-space-lg max-lg:pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-margin-md lg:px-margin-lg">
            <FlashNotice />
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
        <NewExpenseFab />
      </div>
    </TransactionDialogProvider>
  );
}
