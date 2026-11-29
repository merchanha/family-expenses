import { Injectable } from '@nestjs/common';
import type { ContributionListResponse } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { PrismaService } from '../../../prisma/prisma.service';
import { SavingsGoalNotFoundError } from '../domain/savings.errors';
import { contributionInclude, toContributionResponse } from '../infrastructure/savings-goal.mapper';

/** GET /savings-goals/:id/contributions — contributionDate desc, createdAt desc; no pagination (#36). */
@Injectable()
export class ListContributionsQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(ctx: HouseholdContext, goalId: string): Promise<ContributionListResponse> {
    const goal = await this.prisma.savingsGoal.findFirst({ where: { id: goalId, householdId: ctx.householdId }, select: { id: true } });
    if (!goal) throw new SavingsGoalNotFoundError();
    const rows = await this.prisma.savingsContribution.findMany({
      where: { savingsGoalId: goal.id },
      include: contributionInclude(ctx.householdId),
      orderBy: [{ contributionDate: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    });
    return { items: rows.map(toContributionResponse) };
  }
}
