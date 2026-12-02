import { Injectable, Logger } from '@nestjs/common';
import Decimal from 'decimal.js';
import { BUDGET_ALERT_THRESHOLDS, GOAL_MILESTONES, NOTIFICATION_VALUES_VERSION, type BudgetAlertThreshold } from '@tandem/shared';
import { Clock } from '../../../common/clock';
import { shiftMonth, todayInTimeZone } from '../../../common/period';
import { resolveComparisonPeriods } from '../../financial-progress';
import { budgetAlertKey, budgetAlertToCreate } from '../domain/budget-threshold-alert';
import { goalMilestoneKey, goalMilestoneToCreate } from '../domain/goal-milestone-alert';
import { budgetAlertCopy, goalMilestoneCopy, spendingAlertCopy } from '../domain/notification-copy';
import { AlertFactsReader, NotificationRepository, type HouseholdAlertSettings } from '../domain/notification.repository';
import {
  CATEGORY_SPENDING_INCREASE_RULE,
  spendingCategoryAlertKey,
  spendingIncreaseToAlert,
  spendingTotalAlertKey,
  TOTAL_SPENDING_INCREASE_RULE,
} from '../domain/spending-increase-alert';
import { AlertEvaluator, type BudgetTouch, type ExpenseTouch, type GoalProgressTouch } from './alert-evaluator';

interface CurrentMonth {
  settings: HouseholdAlertSettings;
  today: string;
  year: number;
  month: number;
}

const ZERO = new Decimal(0);
const monthOfDate = (date: string) => ({ year: parseInt(date.slice(0, 4), 10), month: parseInt(date.slice(5, 7), 10) });

/**
 * Synchronous, in-process alert generation (decisions #24–#26, #40). Only the CURRENT month in the
 * household timezone ever alerts (a previous-month expense write re-checks its spending baseline), always for the whole household (no partner filter). Every step is
 * isolated: a failure is logged with ids and the error class only, and never reaches the caller.
 */
@Injectable()
export class NotificationAlertEvaluator extends AlertEvaluator {
  private readonly logger = new Logger(NotificationAlertEvaluator.name);

  constructor(
    private readonly notifications: NotificationRepository,
    private readonly facts: AlertFactsReader,
    private readonly clock: Clock,
  ) {
    super();
  }

  async afterExpenseChanges(householdId: string, touched: readonly ExpenseTouch[]): Promise<void> {
    const current = await this.safely('expense', householdId, () => this.currentMonth(householdId));
    if (!current) return;
    const previous = shiftMonth(current.year, current.month, -1);
    const inMonth = (t: ExpenseTouch, ym: { year: number; month: number }) => {
      const d = monthOfDate(t.transactionDate);
      return d.year === ym.year && d.month === ym.month;
    };
    const unique = (list: readonly ExpenseTouch[]) => [...new Set(list.map((t) => t.categoryId))];
    // Budgets: current month only. Spending: a current- OR previous-month write changes the current
    // month's comparison (the previous month is its baseline), so both trigger it.
    const budgetCategoryIds = unique(touched.filter((t) => inMonth(t, current)));
    const spendingCategoryIds = unique(touched.filter((t) => inMonth(t, current) || inMonth(t, previous)));
    for (const categoryId of budgetCategoryIds) {
      await this.safely('budget', householdId, () => this.evaluateBudget(householdId, categoryId, current));
    }
    if (spendingCategoryIds.length > 0) {
      await this.safely('spending', householdId, () => this.evaluateSpending(householdId, spendingCategoryIds, current));
    }
  }

  async afterBudgetChanges(householdId: string, touched: readonly BudgetTouch[]): Promise<void> {
    if (touched.length === 0) return;
    const current = await this.safely('budget', householdId, () => this.currentMonth(householdId));
    if (!current) return;
    const categoryIds = new Set(touched.filter((t) => t.year === current.year && t.month === current.month).map((t) => t.categoryId));
    for (const categoryId of categoryIds) {
      await this.safely('budget', householdId, () => this.evaluateBudget(householdId, categoryId, current));
    }
  }

  /** Decision #40: lifetime milestones, highest-only, archived goals never alert. */
  async afterGoalProgress(householdId: string, goal: GoalProgressTouch): Promise<void> {
    if (goal.archived) return;
    await this.safely('goal', householdId, async () => {
      const keys = GOAL_MILESTONES.map((m) => goalMilestoneKey(goal.goalId, m));
      const existing = new Set(await this.notifications.existingDedupeKeys(householdId, keys));
      const alreadySent = GOAL_MILESTONES.filter((m) => existing.has(goalMilestoneKey(goal.goalId, m)));
      const milestone = goalMilestoneToCreate(new Decimal(goal.progressPercent), alreadySent);
      if (milestone === null) return;
      const { currency } = await this.facts.householdSettings(householdId);
      const metadata = {
        version: NOTIFICATION_VALUES_VERSION,
        currency,
        goalId: goal.goalId,
        goalName: goal.goalName,
        milestone,
        progressPercent: goal.progressPercent,
        currentAmount: goal.currentAmount,
        targetAmount: goal.targetAmount,
      };
      await this.notifications.create({
        householdId,
        type: 'GOAL_MILESTONE',
        metadata,
        dedupeKey: goalMilestoneKey(goal.goalId, milestone),
        ...goalMilestoneCopy(metadata),
      });
    });
  }

  private async currentMonth(householdId: string): Promise<CurrentMonth> {
    const settings = await this.facts.householdSettings(householdId);
    const today = todayInTimeZone(this.clock.now(), settings.timezone);
    return { settings, today, ...monthOfDate(today) };
  }

  /** Decision #24. */
  private async evaluateBudget(householdId: string, categoryId: string, cur: CurrentMonth): Promise<void> {
    const keyOf = (t: BudgetAlertThreshold) => budgetAlertKey(categoryId, cur.year, cur.month, t);
    const existing = new Set(await this.notifications.existingDedupeKeys(householdId, BUDGET_ALERT_THRESHOLDS.map(keyOf)));
    const alreadySent = BUDGET_ALERT_THRESHOLDS.filter((t) => existing.has(keyOf(t)));
    if (alreadySent.includes(100)) return;

    const facts = await this.facts.categoryBudgetMonth(householdId, categoryId, cur.year, cur.month);
    if (!facts || facts.budget === null) return;
    const decision = budgetAlertToCreate(facts.spent, facts.budget, alreadySent);
    if (!decision) return;

    const metadata = {
      version: NOTIFICATION_VALUES_VERSION,
      currency: cur.settings.currency,
      categoryId,
      categoryName: facts.categoryName,
      year: cur.year,
      month: cur.month,
      threshold: decision.threshold,
      utilization: decision.utilization.toFixed(2),
      spent: facts.spent.toFixed(2),
      budget: facts.budget.toFixed(2),
    };
    await this.notifications.create({
      householdId,
      type: 'BUDGET_THRESHOLD',
      metadata,
      dedupeKey: keyOf(decision.threshold),
      ...budgetAlertCopy(metadata),
    });
  }

  /** Decision #25: #16 equivalent periods; category alerts for the touched categories, plus the total. */
  private async evaluateSpending(householdId: string, categoryIds: readonly string[], cur: CurrentMonth): Promise<void> {
    const categoryKeys = new Map(categoryIds.map((id) => [id, spendingCategoryAlertKey(id, cur.year, cur.month)]));
    const totalKey = spendingTotalAlertKey(cur.year, cur.month);
    const existing = new Set(await this.notifications.existingDedupeKeys(householdId, [...categoryKeys.values(), totalKey]));
    const pending = categoryIds.filter((id) => !existing.has(categoryKeys.get(id)!));
    if (pending.length === 0 && existing.has(totalKey)) return;

    const periods = resolveComparisonPeriods(cur.year, cur.month, cur.today);
    const [now, before] = await Promise.all([
      this.facts.expensesBetween(householdId, periods.current.from, periods.current.to),
      this.facts.expensesBetween(householdId, periods.previous.from, periods.previous.to),
    ]);
    const base = {
      version: NOTIFICATION_VALUES_VERSION,
      currency: cur.settings.currency,
      year: cur.year,
      month: cur.month,
      currentFrom: periods.current.from,
      currentTo: periods.current.to,
      previousFrom: periods.previous.from,
      previousTo: periods.previous.to,
    };
    const create = async (
      scope: 'CATEGORY' | 'TOTAL',
      categoryId: string | null,
      categoryName: string | null,
      current: Decimal,
      previous: Decimal,
      percent: Decimal,
      dedupeKey: string,
    ) => {
      const metadata = {
        ...base,
        scope,
        categoryId,
        categoryName,
        current: current.toFixed(2),
        previous: previous.toFixed(2),
        variancePercent: percent.toFixed(2),
      };
      await this.notifications.create({
        householdId,
        type: 'SPENDING_INCREASE',
        metadata,
        dedupeKey,
        ...spendingAlertCopy({
          ...metadata,
          currentPeriod: periods.current,
          previousPeriod: periods.previous,
        }),
      });
    };

    const alerting = pending
      .map((id) => {
        const current = now.byCategory.get(id) ?? ZERO;
        const previous = before.byCategory.get(id) ?? ZERO;
        return { id, current, previous, percent: spendingIncreaseToAlert(current, previous, CATEGORY_SPENDING_INCREASE_RULE) };
      })
      .filter((r): r is typeof r & { percent: Decimal } => r.percent !== null);
    if (alerting.length > 0) {
      const names = await this.facts.categoryNames(householdId, alerting.map((r) => r.id));
      for (const r of alerting) {
        const name = names.get(r.id);
        if (name === undefined) continue;
        await create('CATEGORY', r.id, name, r.current, r.previous, r.percent, categoryKeys.get(r.id)!);
      }
    }

    if (!existing.has(totalKey)) {
      const percent = spendingIncreaseToAlert(now.total, before.total, TOTAL_SPENDING_INCREASE_RULE);
      if (percent) await create('TOTAL', null, null, now.total, before.total, percent, totalKey);
    }
  }

  /** Runs `work`; on failure logs ids + error class only (no amounts or text) and returns undefined. */
  private async safely<T>(step: string, householdId: string, work: () => Promise<T>): Promise<T | undefined> {
    try {
      return await work();
    } catch (error) {
      const kind = error instanceof Error ? error.constructor.name : typeof error;
      this.logger.error(`Alert evaluation failed step=${step} householdId=${householdId} error=${kind}`);
      return undefined;
    }
  }
}
