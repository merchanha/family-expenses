import { CirclePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTransactionDialog } from '@/features/transactions';

/**
 * Floating "New Expense" pill on phones and tablets (PO #68): fixed bottom-right below `lg`, above the
 * safe area, opening the same transaction dialog as the sidebar CTA. Hidden at `lg`+, where the sidebar shows.
 */
export function NewExpenseFab() {
  const { openNew } = useTransactionDialog();
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => openNew()}
      className="fixed right-margin bottom-[calc(var(--spacing-margin)+env(safe-area-inset-bottom))] z-30 flex min-h-14 items-center gap-space-sm rounded-full bg-primary px-space-lg text-label-md whitespace-nowrap text-on-primary shadow-level-3 transition-colors hover:bg-primary-container focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none md:right-margin-md lg:hidden"
    >
      <CirclePlus className="size-5" aria-hidden="true" />
      {t('nav.newExpense')}
    </button>
  );
}
