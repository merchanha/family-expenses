import { Injectable } from '@nestjs/common';
import type { UpdateContributionInput } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { ContributionNotFoundError } from '../domain/savings.errors';
import { SavingsRepository } from '../domain/savings.repository';
import { ContributionRules } from './contribution-rules';
import { GoalProgressAlerts } from './goal-progress-alerts';

/** PATCH /savings-goals/:id/contributions/:contributionId — amount, date, contributor, notes (#35). */
@Injectable()
export class UpdateContributionUseCase {
  constructor(
    private readonly savings: SavingsRepository,
    private readonly rules: ContributionRules,
    private readonly goalAlerts: GoalProgressAlerts,
  ) {}

  async execute(ctx: HouseholdContext, goalId: string, contributionId: string, input: UpdateContributionInput): Promise<void> {
    await this.rules.writableGoal(ctx, goalId);
    if (!(await this.savings.findContribution(ctx.householdId, goalId, contributionId))) throw new ContributionNotFoundError();
    if (input.contributionDate !== undefined) await this.rules.assertDateNotInFuture(ctx, input.contributionDate);
    if (input.contributorId !== undefined) await this.rules.assertContributor(ctx, input.contributorId);
    const { contributorId, ...rest } = input;
    const patch = { ...rest, ...(contributorId !== undefined ? { userId: contributorId } : {}) };
    if (!(await this.savings.updateContribution(ctx.householdId, goalId, contributionId, patch))) throw new ContributionNotFoundError();
    await this.goalAlerts.afterProgressChange(ctx.householdId, goalId);
  }
}
