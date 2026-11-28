import { Injectable } from '@nestjs/common';
import type { CreateTransactionInput } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { assertCategoryAssignable } from '../domain/transaction-rules';
import { PaidByNotMemberError } from '../domain/transaction.errors';
import { TransactionRepository } from '../domain/transaction.repository';
import { AlertEvaluator } from '../../notifications';

/**
 * createdBy = the caller; currency = household default (no conversion in the MVP). Returns the id.
 * Expenses then trigger alert evaluation (after the write; never fails it — decision #26).
 */
@Injectable()
export class CreateTransactionUseCase {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly alerts: AlertEvaluator,
  ) {}

  async execute(ctx: HouseholdContext, input: CreateTransactionInput): Promise<string> {
    const category = await this.transactions.findCategory(ctx.householdId, input.categoryId);
    assertCategoryAssignable(category, input.type, { newlyAssigned: true });
    const paidById = input.paidById ?? null;
    if (paidById && !(await this.transactions.isMember(ctx.householdId, paidById))) throw new PaidByNotMemberError();
    const id = await this.transactions.create({
      householdId: ctx.householdId,
      createdById: ctx.userId,
      type: input.type,
      description: input.description,
      amount: input.amount,
      currency: await this.transactions.householdCurrency(ctx.householdId),
      categoryId: input.categoryId,
      transactionDate: input.transactionDate,
      paidById,
      paymentMethod: input.paymentMethod ?? null,
      notes: input.notes ?? null,
    });
    if (input.type === 'EXPENSE') {
      await this.alerts.afterExpenseChanges(ctx.householdId, [{ categoryId: input.categoryId, transactionDate: input.transactionDate }]);
    }
    return id;
  }
}
