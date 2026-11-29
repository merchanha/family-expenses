import { Injectable } from '@nestjs/common';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { ContributionNotFoundError } from '../domain/savings.errors';
import { SavingsRepository } from '../domain/savings.repository';
import { ContributionRules } from './contribution-rules';

/** DELETE /savings-goals/:id/contributions/:contributionId — recomputes; never alerts or retracts (#40). */
@Injectable()
export class DeleteContributionUseCase {
  constructor(
    private readonly savings: SavingsRepository,
    private readonly rules: ContributionRules,
  ) {}

  async execute(ctx: HouseholdContext, goalId: string, contributionId: string): Promise<void> {
    await this.rules.writableGoal(ctx, goalId);
    if (!(await this.savings.deleteContribution(ctx.householdId, goalId, contributionId))) throw new ContributionNotFoundError();
  }
}
