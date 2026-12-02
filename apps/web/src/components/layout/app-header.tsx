import { useState } from 'react';
import { Menu } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MonthPicker } from '@/components/layout/month-picker';
import { SidebarBrand, SidebarContent } from '@/components/layout/sidebar';
import { PartnerFilter, SplitIndicator, useCurrentHousehold } from '@/features/households';
import { NotificationsBell } from '@/features/notifications';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';

function HeaderSplitIndicator() {
  const { data } = useCurrentHousehold();
  if (!data || data.members.length < 2) return null;
  return <SplitIndicator partner1Percent={data.household.defaultSplitPartner1Percent} className="hidden xl:inline-flex" />;
}

export function AppHeader({ title, monthScoped = false }: { title: string; monthScoped?: boolean }) {
  const [open, setOpen] = useState(false);
  const { t } = useTranslation();
  return (
    <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center md:flex-nowrap justify-between gap-x-space-md gap-y-1 py-space-sm bg-surface/80 px-margin shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl md:px-margin-md">
      <div className="flex min-w-0 flex-1 basis-0 items-center gap-space-sm">
        <Sheet open={open} onOpenChange={setOpen}>
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 lg:hidden"
            aria-label={t('nav.open')}
            onClick={() => setOpen(true)}
          >
            <Menu className="size-5" />
          </Button>
          <SheetContent side="left" className="flex w-72 flex-col gap-0 bg-sidebar p-0">
            <SheetHeader className="px-space-lg pt-space-lg pb-space-md">
              <SheetTitle className="sr-only">{t('nav.navigation')}</SheetTitle>
              <SheetDescription className="sr-only">{t('nav.navigationDescription')}</SheetDescription>
              <SidebarBrand />
            </SheetHeader>
            <SidebarContent onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
        <h1 title={title} className="min-w-0 truncate font-headline text-headline-sm text-on-surface md:text-headline-md">{title}</h1>
      </div>
      {/* Below md the month picker gets its own row so the header fits 360px. */}
      {monthScoped && <MonthPicker className="order-last w-full justify-center md:order-none md:w-auto md:shrink-0" />}
      <div className="ml-auto flex shrink-0 items-center gap-space-sm">
        <PartnerFilter />
        <HeaderSplitIndicator />
        <NotificationsBell />
      </div>
    </header>
  );
}
