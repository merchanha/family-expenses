import { Injectable } from '@nestjs/common';
import type { UpdateSavingsGoalInput } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { SavingsGoalNotFoundError } from '../domain/savings.errors';
import { SavingsRepository } from '../domain/savings.repository';
import { GoalProgressAlerts } from './goal-progress-alerts';

/** PATCH /savings-goals/:id. A target change re-derives status (#33) and may reach a milestone (#40). */
@Injectable()
export class UpdateSavingsGoalUseCase {
  constructor(
    private readonly savings: SavingsRepository,
    private readonly goalAlerts: GoalProgressAlerts,
  ) {}

  async execute(ctx: HouseholdContext, goalId: string, input: UpdateSavingsGoalInput): Promise<void> {
    if (!(await this.savings.updateGoal(ctx.householdId, goalId, input))) throw new SavingsGoalNotFoundError();
    if (input.targetAmount !== undefined) await this.goalAlerts.afterProgressChange(ctx.householdId, goalId);
  }
}
