import { Injectable } from '@nestjs/common';
import type { CreateContributionInput } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { SavingsGoalNotFoundError } from '../domain/savings.errors';
import { SavingsRepository } from '../domain/savings.repository';
import { ContributionRules } from './contribution-rules';
import { GoalProgressAlerts } from './goal-progress-alerts';

/**
 * POST /savings-goals/:id/contributions. Date defaults to today (household tz), contributor to the
 * caller. The repository recomputes currentAmount + status in the same DB transaction (#35); the
 * milestone check runs after commit (#40). Contributions are never transactions or expenses.
 */
@Injectable()
export class CreateContributionUseCase {
  constructor(
    private readonly savings: SavingsRepository,
    private readonly rules: ContributionRules,
    private readonly goalAlerts: GoalProgressAlerts,
  ) {}

  async execute(ctx: HouseholdContext, goalId: string, input: CreateContributionInput): Promise<void> {
    await this.rules.writableGoal(ctx, goalId);
    const contributionDate = input.contributionDate ?? (await this.rules.today(ctx));
    await this.rules.assertDateNotInFuture(ctx, contributionDate);
    const userId = input.contributorId ?? ctx.userId;
    await this.rules.assertContributor(ctx, userId);
    const created = await this.savings.createContribution(ctx.householdId, goalId, {
      userId,
      amount: input.amount,
      contributionDate,
      notes: input.notes ?? null,
    });
    if (!created) throw new SavingsGoalNotFoundError();
    await this.goalAlerts.afterProgressChange(ctx.householdId, goalId);
  }
}
