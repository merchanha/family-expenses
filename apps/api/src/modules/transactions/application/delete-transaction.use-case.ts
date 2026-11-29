import { Injectable } from '@nestjs/common';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { TransactionNotFoundError } from '../domain/transaction.errors';
import { TransactionRepository } from '../domain/transaction.repository';
import { AlertEvaluator } from '../../notifications';

/**
 * Hard delete; summaries are computed from stored rows, so they update automatically (BR §2.9).
 * Deleting an expense triggers evaluation (decision #24); existing alerts are never retracted.
 */
@Injectable()
export class DeleteTransactionUseCase {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly alerts: AlertEvaluator,
  ) {}

  async execute(ctx: HouseholdContext, transactionId: string): Promise<void> {
    const current = await this.transactions.findById(ctx.householdId, transactionId);
    if (!current || !(await this.transactions.delete(ctx.householdId, transactionId))) throw new TransactionNotFoundError();
    if (current.type === 'EXPENSE') {
      await this.alerts.afterExpenseChanges(ctx.householdId, [{ categoryId: current.categoryId, transactionDate: current.transactionDate }]);
    }
  }
}
