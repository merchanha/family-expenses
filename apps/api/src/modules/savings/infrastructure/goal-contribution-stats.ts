import type { PartnerSlot } from '@tandem/shared';
import type { PrismaService } from '../../../prisma/prisma.service';
import { emptyStats, toDecimalJs, type GoalContributionStats } from './savings-goal.mapper';

/** Σ and count per goal, split by the contributor's partner slot in this household (SQL groupBy). */
export async function loadGoalContributionStats(
  prisma: PrismaService,
  householdId: string,
  goalIds: readonly string[],
): Promise<Map<string, GoalContributionStats>> {
  const out = new Map<string, GoalContributionStats>();
  if (goalIds.length === 0) return out;
  const [groups, members] = await Promise.all([
    prisma.savingsContribution.groupBy({
      by: ['savingsGoalId', 'userId'],
      where: { savingsGoalId: { in: [...goalIds] }, savingsGoal: { householdId } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.householdMember.findMany({ where: { householdId }, select: { userId: true, partnerSlot: true } }),
  ]);
  const slotOf = new Map<string, PartnerSlot>(members.map((m) => [m.userId, m.partnerSlot]));
  for (const g of groups) {
    const s = out.get(g.savingsGoalId) ?? emptyStats();
    s.count += g._count._all;
    const slot = slotOf.get(g.userId);
    if (slot && g._sum.amount) s.byPartner[slot] = s.byPartner[slot].plus(toDecimalJs(g._sum.amount));
    out.set(g.savingsGoalId, s);
  }
  return out;
}
