import type { HouseholdMember, PartnerSlot, TransactionType } from '@tandem/shared';
import { i18n } from '@/lib/i18n';

/** "Gasto" / "Expense" in the active language. */
export function typeLabel(type: TransactionType): string {
  return i18n.t(`common:transactionType.${type}`);
}

/** Form value for "Shared" (not attributed to one partner → paidById null). */
export const SHARED_PAYER = '';

export interface WhoPaidOption {
  /** userId, or SHARED_PAYER. */
  value: string;
  label: string;
  slot: PartnerSlot | null;
}

/** "Who paid for this?" — each member by name (Partner 1 first), then Shared. */
export function whoPaidOptions(
  members: Pick<HouseholdMember, 'userId' | 'partnerSlot' | 'displayName' | 'name'>[],
  label: (m: Pick<HouseholdMember, 'displayName' | 'name'>) => string,
): WhoPaidOption[] {
  const sorted = [...members].sort((a, b) => a.partnerSlot.localeCompare(b.partnerSlot));
  return [
    ...sorted.map((m) => ({ value: m.userId, label: label(m), slot: m.partnerSlot })),
    { value: SHARED_PAYER, label: i18n.t('common:shared'), slot: null },
  ];
}
