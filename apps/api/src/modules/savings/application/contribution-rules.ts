import { Injectable } from '@nestjs/common';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { Clock } from '../../../common/clock';
import { todayInTimeZone } from '../../../common/period';
import { isFutureContributionDate } from '../domain/goal-progress';
import type { GoalState } from '../domain/savings-goal';
import { ContributionDateInFutureError, ContributorNotMemberError, SavingsGoalArchivedError, SavingsGoalNotFoundError } from '../domain/savings.errors';
import { SavingsRepository } from '../domain/savings.repository';

/** Checks shared by the contribution use cases (decision #35). */
@Injectable()
export class ContributionRules {
  constructor(
    private readonly savings: SavingsRepository,
    private readonly clock: Clock,
  ) {}

  /** The goal of this household, not archived. */
  async writableGoal(ctx: HouseholdContext, goalId: string): Promise<GoalState> {
    const goal = await this.savings.findGoal(ctx.householdId, goalId);
    if (!goal) throw new SavingsGoalNotFoundError();
    if (goal.status === 'ARCHIVED') throw new SavingsGoalArchivedError();
    return goal;
  }

  async today(ctx: HouseholdContext): Promise<string> {
    const { timezone } = await this.savings.householdSettings(ctx.householdId);
    return todayInTimeZone(this.clock.now(), timezone);
  }

  async assertDateNotInFuture(ctx: HouseholdContext, contributionDate: string): Promise<void> {
    if (isFutureContributionDate(contributionDate, await this.today(ctx))) throw new ContributionDateInFutureError();
  }

  async assertContributor(ctx: HouseholdContext, userId: string): Promise<void> {
    if (userId !== ctx.userId && !(await this.savings.isMember(ctx.householdId, userId))) throw new ContributorNotMemberError();
  }
}
