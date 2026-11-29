import { Injectable } from '@nestjs/common';
import type { CopyPreviousMonthBudgetsInput } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { shiftMonth } from '../../../common/period';
import { BudgetRepository } from '../domain/budget.repository';
import { AlertEvaluator } from '../../notifications';

/**
 * POST /budgets/copy-previous-month — explicit "copy last month" (decision #18; no implicit carryover).
 * Copies M−1 budgets of ACTIVE expense categories that have no budget in M. Never overwrites.
 * Each copied budget is then evaluated for alerts (decision #24).
 */
@Injectable()
export class CopyPreviousMonthBudgetsUseCase {
  constructor(
    private readonly budgets: BudgetRepository,
    private readonly alerts: AlertEvaluator,
  ) {}

  async execute(ctx: HouseholdContext, input: CopyPreviousMonthBudgetsInput): Promise<number> {
    const target = { year: input.year, month: input.month };
    const [previous, current] = await Promise.all([
      this.budgets.listForMonth(ctx.householdId, shiftMonth(target.year, target.month, -1)),
      this.budgets.listForMonth(ctx.householdId, target),
    ]);
    const alreadyBudgeted = new Set(current.map((b) => b.categoryId));
    const toCreate = previous
      .filter((b) => b.category.isActive && b.category.type === 'EXPENSE' && !alreadyBudgeted.has(b.categoryId))
      .map((b) => ({
        householdId: ctx.householdId,
        categoryId: b.categoryId,
        ...target,
        amount: b.amount,
        currency: b.currency,
        splitPartner1Percent: b.splitPartner1Percent,
      }));
    if (toCreate.length === 0) return 0;
    const created = await this.budgets.createMany(toCreate);
    if (created > 0) await this.alerts.afterBudgetChanges(ctx.householdId, toCreate.map((b) => ({ categoryId: b.categoryId, ...target })));
    return created;
  }
}
