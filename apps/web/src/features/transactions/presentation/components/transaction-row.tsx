import type { Transaction } from '@tandem/shared';
import { useTranslation } from 'react-i18next';
import { MoneyAmount } from '@/components/money-amount';
import { PartnerChip } from '@/components/partner-chip';
import { formatCalendarDate } from '@/lib/month';
import { CategoryIcon } from '@/features/categories';
import { typeLabel } from '@/features/transactions/domain/transaction-display';

interface TransactionRowProps {
  transaction: Transaction;
  onSelect?(transaction: Transaction): void;
}

/** One transaction: category tile, description, paid-by chip, category · date · created by, signed amount. */
export function TransactionRow({ transaction: tx, onSelect }: TransactionRowProps) {
  const { t } = useTranslation('transactions');
  // PO #70: line 1 = description (truncated) + amount (never truncated); line 2 = muted meta that wraps.
  const content = (
    <>
      <CategoryIcon icon={tx.category.icon} color={tx.category.color} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-baseline justify-between gap-space-sm">
          <span title={tx.description} className="min-w-0 truncate text-label-md text-on-surface">
            {tx.description}
          </span>
          <span className="shrink-0">
            <span className="sr-only">{typeLabel(tx.type)}:</span>
            <MoneyAmount amount={tx.amount} type={tx.type} currency={tx.currency} className="font-headline text-headline-sm" />
          </span>
        </div>
        <span className="flex min-w-0 flex-wrap items-center gap-x-space-sm gap-y-1 text-body-sm text-on-surface-variant">
          <PartnerChip person={tx.paidBy} role={t('row.paidBy')} className="max-w-full" />
          <span className="flex min-w-0 max-w-full items-center gap-x-space-sm">
            <span title={tx.category.name} className="min-w-0 truncate">{tx.category.name}</span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0 tabular">{formatCalendarDate(tx.transactionDate)}</span>
          </span>
          <span title={tx.createdBy.name} className="hidden truncate md:inline">{t('row.addedBy', { name: tx.createdBy.name })}</span>
        </span>
      </div>
    </>
  );

  const className = 'flex w-full items-center gap-space-md px-space-md py-space-sm text-left pointer-coarse:min-h-11';
  if (!onSelect) return <div className={className}>{content}</div>;
  return (
    <button
      type="button"
      onClick={() => onSelect(tx)}
      aria-label={t('row.editAria', { description: tx.description })}
      className={`${className} transition-colors hover:bg-surface-container-low focus-visible:bg-surface-container-low focus-visible:outline-none`}
    >
      {content}
    </button>
  );
}
