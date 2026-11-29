import Decimal from 'decimal.js';
import type { NotificationPreferences, NotificationType } from '@tandem/shared';
import { AlertEvaluator, type BudgetTouch, type ExpenseTouch, type GoalProgressTouch } from '../application/alert-evaluator';
import {
  AlertFactsReader,
  NotificationPreferenceRepository,
  NotificationRepository,
  type CategoryBudgetMonth,
  type ExpenseTotals,
  type NewHouseholdNotification,
} from '../domain/notification.repository';

/** Records what transactions / budgets / savings asked to evaluate. */
export class RecordingAlertEvaluator extends AlertEvaluator {
  readonly expenses: { householdId: string; touched: ExpenseTouch[] }[] = [];
  readonly budgets: { householdId: string; touched: BudgetTouch[] }[] = [];
  readonly goals: { householdId: string; goal: GoalProgressTouch }[] = [];
  /** Set to make afterGoalProgress throw (callers must not depend on it succeeding). */
  failGoals = false;
  async afterExpenseChanges(householdId: string, touched: readonly ExpenseTouch[]) {
    this.expenses.push({ householdId, touched: [...touched] });
  }
  async afterBudgetChanges(householdId: string, touched: readonly BudgetTouch[]) {
    this.budgets.push({ householdId, touched: [...touched] });
  }
  async afterGoalProgress(householdId: string, goal: GoalProgressTouch) {
    if (this.failGoals) throw new Error('evaluator down');
    this.goals.push({ householdId, goal: { ...goal } });
  }
}

export interface StoredNotification extends Omit<NewHouseholdNotification, 'type' | 'metadata'> {
  id: string;
  type: NotificationType;
  userId: string | null;
  metadata: unknown;
  createdAt: Date;
}

let seq = 0;

export class InMemoryNotificationRepository extends NotificationRepository {
  readonly rows: StoredNotification[] = [];
  readonly reads: { notificationId: string; userId: string; readAt: Date }[] = [];
  /** Set to make create() throw (evaluator must swallow it). */
  failCreate = false;

  async existingDedupeKeys(householdId: string, keys: readonly string[]) {
    return this.rows.filter((r) => r.householdId === householdId && keys.includes(r.dedupeKey)).map((r) => r.dedupeKey);
  }
  async create(n: NewHouseholdNotification) {
    if (this.failCreate) throw new Error('boom');
    if (this.rows.some((r) => r.householdId === n.householdId && r.dedupeKey === n.dedupeKey)) return false;
    this.rows.push({ ...n, id: `n_${++seq}`, userId: null, createdAt: new Date(2026, 10, 1, 0, 0, seq) });
    return true;
  }
  async isVisible(householdId: string, userId: string, id: string) {
    return this.rows.some((r) => r.id === id && r.householdId === householdId && (r.userId === null || r.userId === userId));
  }
  async markRead(notificationId: string, userId: string, at: Date) {
    if (!this.reads.some((r) => r.notificationId === notificationId && r.userId === userId)) this.reads.push({ notificationId, userId, readAt: at });
  }
  async markAllRead(householdId: string, userId: string, hidden: readonly NotificationType[], upTo: Date) {
    let n = 0;
    for (const r of this.rows) {
      if (r.householdId !== householdId || (r.userId !== null && r.userId !== userId) || hidden.includes(r.type) || r.createdAt > upTo) continue;
      if (this.reads.some((x) => x.notificationId === r.id && x.userId === userId)) continue;
      this.reads.push({ notificationId: r.id, userId, readAt: upTo });
      n += 1;
    }
    return n;
  }
}

export class InMemoryPreferenceRepository extends NotificationPreferenceRepository {
  readonly rows = new Map<string, NotificationPreferences>();
  async find(userId: string) {
    return this.rows.get(userId) ?? null;
  }
  async save(userId: string, prefs: NotificationPreferences) {
    this.rows.set(userId, { ...prefs });
    return { ...prefs };
  }
}

export interface FakeExpense {
  householdId: string;
  categoryId: string;
  date: string;
  amount: string;
}

/** Sums fake expenses the way the Prisma reader does (whole household, transactionDate). */
export class FakeAlertFacts extends AlertFactsReader {
  timezone = 'America/Argentina/Buenos_Aires';
  readonly categories: { householdId: string; id: string; name: string }[] = [];
  readonly budgets: { householdId: string; categoryId: string; year: number; month: number; amount: string }[] = [];
  readonly expenses: FakeExpense[] = [];
  failBudgetFacts = false;

  async householdSettings() {
    return { timezone: this.timezone, currency: 'ARS' };
  }
  async categoryBudgetMonth(householdId: string, categoryId: string, year: number, month: number): Promise<CategoryBudgetMonth | null> {
    if (this.failBudgetFacts) throw new TypeError('facts down');
    const c = this.categories.find((x) => x.householdId === householdId && x.id === categoryId);
    if (!c) return null;
    const b = this.budgets.find((x) => x.householdId === householdId && x.categoryId === categoryId && x.year === year && x.month === month);
    const prefix = `${year}-${String(month).padStart(2, '0')}`;
    const spent = this.expenses
      .filter((e) => e.householdId === householdId && e.categoryId === categoryId && e.date.startsWith(prefix))
      .reduce((s, e) => s.plus(e.amount), new Decimal(0));
    return { categoryName: c.name, budget: b ? new Decimal(b.amount) : null, spent };
  }
  async expensesBetween(householdId: string, from: string, to: string): Promise<ExpenseTotals> {
    const byCategory = new Map<string, Decimal>();
    let total = new Decimal(0);
    for (const e of this.expenses) {
      if (e.householdId !== householdId || e.date < from || e.date > to) continue;
      byCategory.set(e.categoryId, (byCategory.get(e.categoryId) ?? new Decimal(0)).plus(e.amount));
      total = total.plus(e.amount);
    }
    return { total, byCategory };
  }
  async categoryNames(householdId: string, ids: readonly string[]) {
    return new Map(this.categories.filter((c) => c.householdId === householdId && ids.includes(c.id)).map((c) => [c.id, c.name]));
  }
}
