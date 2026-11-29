import { Injectable } from '@nestjs/common';
import type { PartnerSlot } from '@tandem/shared';
import { dateOnlyToDate, dateToDateOnly } from '../../../common/period';
import { PrismaService } from '../../../prisma/prisma.service';
import { CONTEXT_LIMITS, sanitizeDataText, type FinanceContext, type PartnerLabel } from '../domain/finance-context';

const LABEL: Record<PartnerSlot, PartnerLabel> = { PARTNER_1: 'Partner 1', PARTNER_2: 'Partner 2' };

export interface RecentTransactionsResult {
  partners: FinanceContext['partners'];
  recentTransactions: FinanceContext['recentTransactions'];
}

/**
 * Read-only: the period's most recent transaction lines for the Co-pilot (#47), scoped by the
 * guard-resolved householdId. Selects only what the model may see: no ids, no emails, no notes.
 * Paid by = the member's display name, else "Partner 1"/"Partner 2"; unattributed = "Shared".
 */
@Injectable()
export class RecentTransactionsQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(householdId: string, from: string, to: string): Promise<RecentTransactionsResult> {
    const where = { householdId, transactionDate: { gte: dateOnlyToDate(from), lte: dateOnlyToDate(to) } };
    const [members, rows, total] = await Promise.all([
      this.prisma.householdMember.findMany({
        where: { householdId },
        select: { userId: true, partnerSlot: true, displayName: true },
        orderBy: { partnerSlot: 'asc' },
      }),
      this.prisma.transaction.findMany({
        where,
        select: { transactionDate: true, type: true, description: true, amount: true, paidById: true, category: { select: { name: true } } },
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        take: CONTEXT_LIMITS.transactions,
      }),
      this.prisma.transaction.count({ where }),
    ]);
    const partners = members.map((m) => ({
      slot: LABEL[m.partnerSlot],
      name: sanitizeDataText(m.displayName?.trim() || LABEL[m.partnerSlot], CONTEXT_LIMITS.nameLength),
    }));
    const nameOf = new Map(members.map((m, i) => [m.userId, partners[i].name]));
    return {
      partners,
      recentTransactions: {
        shown: rows.length,
        totalInPeriod: total,
        items: rows.map((r) => ({
          date: dateToDateOnly(r.transactionDate),
          type: r.type,
          description: sanitizeDataText(r.description, CONTEXT_LIMITS.descriptionLength),
          amount: r.amount.toFixed(2),
          category: sanitizeDataText(r.category.name, CONTEXT_LIMITS.nameLength),
          paidBy: (r.paidById && nameOf.get(r.paidById)) || 'Shared',
        })),
      },
    };
  }
}
