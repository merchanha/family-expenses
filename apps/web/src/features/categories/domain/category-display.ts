import type { TransactionType } from '@tandem/shared';
import { i18n } from '@/lib/i18n';

/** "Gasto" / "Expense" in the active language. */
export function typeLabel(type: TransactionType): string {
  return i18n.t(`common:transactionType.${type}`);
}

export function typePluralLabel(type: TransactionType): string {
  return i18n.t(`categories:typePlural.${type}`);
}

/** "Usada en 3 movimientos" / "Used by 3 transactions" / "Not used yet". */
export function usageLabel(count: number): string {
  return i18n.t('categories:usage', { count });
}
