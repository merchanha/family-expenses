import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { SavingsGoalStatus } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { Clock } from '../../../common/clock';
import { todayInTimeZone } from '../../../common/period';
import { GetBudgetUtilizationQuery } from '../../budgets';
import { GetFinancialProgressQuery } from '../../financial-progress';
import { ListSavingsGoalsQuery } from '../../savings';
import { GetPeriodSummaryQuery } from '../../summaries';
import type { AiTask } from '../domain/ai-text-generator';
import { AiFuturePeriodError } from '../domain/ai-insights.errors';
import { CONTEXT_LIMITS, isFutureMonth, sanitizeDataText, type FinanceContext, type MoneyChange } from '../domain/finance-context';
import { HouseholdTimezoneQuery } from './household-timezone.query';
import { RecentTransactionsQuery } from './recent-transactions.query';

const name = (value: string) => sanitizeDataText(value, CONTEXT_LIMITS.nameLength);
const change = (m: { current: string; previous: string; changeAmount: string; changePercent: string | null }): MoneyChange => ({
  current: m.current,
  previous: m.previous,
  changeAmount: m.changeAmount,
  changePercent: m.changePercent,
});

/**
 * FOR-86 / decision #47: the Co-pilot's view of one month, built only from the guard-resolved
 * household and only through the existing read queries (the same numbers as the screens). Whole
 * household: the partner filter never applies. Adds no financial math — it only selects, renames,
 * orders and bounds what those queries return. A future month (household timezone) → 422
 * FUTURE_PERIOD with AI wording, before any other query runs.
 */
@Injectable()
export class FinanceContextAssembler {
  constructor(
    private readonly periodSummary: GetPeriodSummaryQuery,
    private readonly budgetUtilization: GetBudgetUtilizationQuery,
    private readonly financialProgress: GetFinancialProgressQuery,
    private readonly savingsGoals: ListSavingsGoalsQuery,
    private readonly recentTransactions: RecentTransactionsQuery,
    private readonly timezone: HouseholdTimezoneQuery,
    private readonly clock: Clock,
  ) {}

  async assemble(ctx: HouseholdContext, year: number, month: number, task: AiTask): Promise<FinanceContext> {
    const today = todayInTimeZone(this.clock.now(), await this.timezone.execute(ctx.householdId));
    if (isFutureMonth(year, month, today)) throw new AiFuturePeriodError(task);
    const progress = await this.financialProgress.execute(ctx, { year, month, window: 'MOM' });
    const [summary, budgets, goals] = await Promise.all([
      this.periodSummary.execute(ctx, { year, month }),
      this.budgetUtilization.execute(ctx, { year, month }),
      this.savingsGoals.execute(ctx),
    ]);
    const lines = await this.recentTransactions.execute(ctx.householdId, summary.period.from, summary.period.to);

    const expenseCategories = budgets.items
      .filter((i) => i.budget !== null || !new Decimal(i.spent).isZero())
      .sort((a, b) => new Decimal(b.spent).comparedTo(a.spent) || a.category.name.localeCompare(b.category.name))
      .slice(0, CONTEXT_LIMITS.categories)
      .map((i) => ({
        name: name(i.category.name),
        spent: i.spent,
        budget: i.budget?.amount ?? null,
        remaining: i.remaining,
        utilizationPercent: i.utilization,
        status: i.status,
      }));

    return {
      currency: summary.currency,
      period: { year, month, from: summary.period.from, to: summary.period.to },
      partners: lines.partners,
      totals: {
        income: summary.income,
        expenses: summary.expenses,
        netCashFlowBuffer: summary.netCashFlowBuffer,
        savingsRatePercent: summary.savingsRate,
        savingsContributions: summary.savingsContributions,
        availableBalance: summary.availableBalance,
        transactionCount: summary.transactionCount,
      },
      expenseCategories,
      comparison: {
        currentRange: progress.current,
        previousRange: progress.previous,
        isPartialMonth: progress.isPartial,
        totalSpending: change(progress.kpis.totalSpending),
        income: change(progress.kpis.householdIncome),
        netCashFlowBuffer: change(progress.kpis.netCashFlowBuffer),
        savingsRatePercent: progress.kpis.savingsRate,
        categories: progress.categories.slice(0, CONTEXT_LIMITS.categories).map((c) => ({
          name: name(c.category.name),
          current: c.current,
          previous: c.previous,
          changeAmount: c.varianceAmount,
          changePercent: c.variancePercent,
        })),
      },
      savingsGoals: goals.items
        .filter((g) => g.status !== SavingsGoalStatus.ARCHIVED)
        .slice(0, CONTEXT_LIMITS.goals)
        .map((g) => ({
          name: name(g.name),
          target: g.targetAmount,
          saved: g.currentAmount,
          remaining: g.remainingAmount,
          progressPercent: g.progressPercent,
          targetDate: g.targetDate,
          status: g.status,
        })),
      recentTransactions: lines.recentTransactions,
    };
  }
}
