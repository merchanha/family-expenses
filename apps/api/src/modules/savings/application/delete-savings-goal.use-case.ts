import { Injectable } from '@nestjs/common';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { SavingsGoalHasContributionsError, SavingsGoalNotFoundError } from '../domain/savings.errors';
import { SavingsRepository } from '../domain/savings.repository';

/** DELETE /savings-goals/:id — only without contributions, else 409 (decision #34). */
@Injectable()
export class DeleteSavingsGoalUseCase {
  constructor(private readonly savings: SavingsRepository) {}

  async execute(ctx: HouseholdContext, goalId: string): Promise<void> {
    const result = await this.savings.deleteGoal(ctx.householdId, goalId);
    if (result === 'NOT_FOUND') throw new SavingsGoalNotFoundError();
    if (result === 'HAS_CONTRIBUTIONS') throw new SavingsGoalHasContributionsError();
  }
}
