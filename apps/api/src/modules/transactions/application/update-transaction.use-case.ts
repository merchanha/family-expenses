import { Injectable } from '@nestjs/common';
import type { UpdateTransactionInput } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { assertCategoryAssignable } from '../domain/transaction-rules';
import { PaidByNotMemberError, TransactionNotFoundError } from '../domain/transaction.errors';
import { TransactionRepository } from '../domain/transaction.repository';
import { AlertEvaluator, type ExpenseTouch } from '../../notifications';

/**
 * Partial edit; the category/type rule is checked on the resulting values. createdBy never changes.
 * Alerts are evaluated for both the old and the new expense category-month (decision #24).
 */
@Injectable()
export class UpdateTransactionUseCase {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly alerts: AlertEvaluator,
  ) {}

  async execute(ctx: HouseholdContext, transactionId: string, input: UpdateTransactionInput): Promise<void> {
    const current = await this.transactions.findById(ctx.householdId, transactionId);
    if (!current) throw new TransactionNotFoundError();

    const type = input.type ?? current.type;
    const categoryId = input.categoryId ?? current.categoryId;
    if (input.type !== undefined || input.categoryId !== undefined) {
      const category = await this.transactions.findCategory(ctx.householdId, categoryId);
      assertCategoryAssignable(category, type, { newlyAssigned: categoryId !== current.categoryId });
    }
    if (input.paidById && !(await this.transactions.isMember(ctx.householdId, input.paidById))) {
      throw new PaidByNotMemberError();
    }
    await this.transactions.update(ctx.householdId, transactionId, input);

    const touched: ExpenseTouch[] = [];
    if (current.type === 'EXPENSE') touched.push({ categoryId: current.categoryId, transactionDate: current.transactionDate });
    if (type === 'EXPENSE') touched.push({ categoryId, transactionDate: input.transactionDate ?? current.transactionDate });
    if (touched.length > 0) await this.alerts.afterExpenseChanges(ctx.householdId, touched);
  }
}
