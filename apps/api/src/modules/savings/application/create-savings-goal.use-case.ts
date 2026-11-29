import { Injectable } from '@nestjs/common';
import type { CreateSavingsGoalInput } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { SavingsRepository } from '../domain/savings.repository';

/** POST /savings-goals. Currency = household default; starts ACTIVE with 0 saved. Never alerts (#40). */
@Injectable()
export class CreateSavingsGoalUseCase {
  constructor(private readonly savings: SavingsRepository) {}

  async execute(ctx: HouseholdContext, input: CreateSavingsGoalInput): Promise<string> {
    const { currency } = await this.savings.householdSettings(ctx.householdId);
    return this.savings.createGoal({
      householdId: ctx.householdId,
      name: input.name,
      description: input.description ?? null,
      targetAmount: input.targetAmount,
      currency,
      targetDate: input.targetDate ?? null,
      splitPartner1Percent: input.splitPartner1Percent ?? null,
    });
  }
}
