import { Injectable } from '@nestjs/common';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { SavingsGoalNotFoundError } from '../domain/savings.errors';
import { SavingsRepository } from '../domain/savings.repository';

/** POST /savings-goals/:id/unarchive — re-derives ACTIVE/COMPLETED; idempotent; never alerts (#33, #40). */
@Injectable()
export class UnarchiveSavingsGoalUseCase {
  constructor(private readonly savings: SavingsRepository) {}

  async execute(ctx: HouseholdContext, goalId: string): Promise<void> {
    if (!(await this.savings.setArchived(ctx.householdId, goalId, false))) throw new SavingsGoalNotFoundError();
  }
}
