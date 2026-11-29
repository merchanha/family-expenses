import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import type { SavingsGoalListResponse } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { percentOf } from '../../../common/percent';
import { PrismaService } from '../../../prisma/prisma.service';
import { loadGoalContributionStats } from '../infrastructure/goal-contribution-stats';
import { emptyStats, toDecimalJs, toGoalResponse } from '../infrastructure/savings-goal.mapper';

/** GET /savings-goals — every status, createdAt asc; summary over non-archived goals (#36). */
@Injectable()
export class ListSavingsGoalsQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(ctx: HouseholdContext): Promise<SavingsGoalListResponse> {
    const rows = await this.prisma.savingsGoal.findMany({
      where: { householdId: ctx.householdId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const stats = await loadGoalContributionStats(this.prisma, ctx.householdId, rows.map((r) => r.id));
    const live = rows.filter((r) => r.status !== 'ARCHIVED');
    const totalSaved = live.reduce((s, r) => s.plus(toDecimalJs(r.currentAmount)), new Decimal(0));
    const totalTarget = live.reduce((s, r) => s.plus(toDecimalJs(r.targetAmount)), new Decimal(0));
    return {
      items: rows.map((r) => toGoalResponse(r, stats.get(r.id) ?? emptyStats())),
      summary: {
        totalSaved: totalSaved.toFixed(2),
        totalTarget: totalTarget.toFixed(2),
        progressPercent: percentOf(totalSaved, totalTarget)?.toFixed(2) ?? null,
      },
    };
  }
}
