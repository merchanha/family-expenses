import { Injectable } from '@nestjs/common';
import type { SavingsGoal } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { PrismaService } from '../../../prisma/prisma.service';
import { SavingsGoalNotFoundError } from '../domain/savings.errors';
import { loadGoalContributionStats } from '../infrastructure/goal-contribution-stats';
import { emptyStats, toGoalResponse } from '../infrastructure/savings-goal.mapper';

/** GET /savings-goals/:id, and the response of every goal / contribution write (#36). */
@Injectable()
export class GetSavingsGoalQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(ctx: HouseholdContext, goalId: string): Promise<SavingsGoal> {
    const row = await this.prisma.savingsGoal.findFirst({ where: { id: goalId, householdId: ctx.householdId } });
    if (!row) throw new SavingsGoalNotFoundError();
    const stats = await loadGoalContributionStats(this.prisma, ctx.householdId, [row.id]);
    return toGoalResponse(row, stats.get(row.id) ?? emptyStats());
  }
}
