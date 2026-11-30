import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Brand } from '@/components/layout/brand';
import { LanguageSwitcher } from '@/components/language-switcher';
import { useChangeLanguage } from '@/features/households';
import { PageFallback } from '@/components/layout/page-fallback';

/** Bare layout for unauthenticated routes (sign-in, create account, reset password, onboarding). */
export function PublicLayout() {
  const { language, change } = useChangeLanguage();
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="flex h-16 items-center justify-between gap-space-sm px-margin md:px-margin-md">
        <Brand />
        {/* Saved on this browser (and on the account when signed in, e.g. onboarding) — PO #60. */}
        <LanguageSwitcher value={language} onChange={(next) => void change(next).catch(() => undefined)} />
      </header>
      <main className="flex flex-1 flex-col items-center px-margin py-space-xl md:py-margin-lg">
        <div className="w-full max-w-lg">
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
