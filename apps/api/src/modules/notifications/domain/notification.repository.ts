import type Decimal from 'decimal.js';
import type {
  BudgetThresholdMetadata,
  GoalMilestoneMetadata,
  NOTIFICATION_VALUES_VERSION,
  NotificationPreferences,
  NotificationType,
  SpendingIncreaseMetadata,
} from '@tandem/shared';

/** New rows always store versioned structured values (P7, FOR-118); only pre-P7 rows lack them (#62). */
type Structured<T> = T & { version: typeof NOTIFICATION_VALUES_VERSION; currency: string };

export type NewNotification =
  | { type: 'BUDGET_THRESHOLD'; metadata: Structured<BudgetThresholdMetadata> }
  | { type: 'SPENDING_INCREASE'; metadata: Structured<SpendingIncreaseMetadata> }
  | { type: 'GOAL_MILESTONE'; metadata: Structured<GoalMilestoneMetadata> };

/** Household-wide alert (userId null, decision #23) with its snapshot copy and dedupe key. */
export type NewHouseholdNotification = NewNotification & {
  householdId: string;
  title: string;
  description: string;
  dedupeKey: string;
};

/** Write side + per-user read state. Every method is scoped by householdId (or by the caller's own userId). */
export abstract class NotificationRepository {
  /** Which of `keys` already exist for this household. */
  abstract existingDedupeKeys(householdId: string, keys: readonly string[]): Promise<string[]>;
  /** Idempotent on (householdId, dedupeKey): false when the alert was already sent (decision #26). */
  abstract create(notification: NewHouseholdNotification): Promise<boolean>;
  /** In my household and addressed to everyone or to me. */
  abstract isVisible(householdId: string, userId: string, notificationId: string): Promise<boolean>;
  /** Idempotent. */
  abstract markRead(notificationId: string, userId: string, at: Date): Promise<void>;
  /** Marks every visible, not-hidden notification created up to `upTo` as read; returns how many changed. */
  abstract markAllRead(householdId: string, userId: string, hiddenTypes: readonly NotificationType[], upTo: Date): Promise<number>;
}

export abstract class NotificationPreferenceRepository {
  /** null = never saved (defaults apply). */
  abstract find(userId: string): Promise<NotificationPreferences | null>;
  abstract save(userId: string, prefs: NotificationPreferences): Promise<NotificationPreferences>;
}

export interface HouseholdAlertSettings {
  timezone: string;
  currency: string;
}

export interface CategoryBudgetMonth {
  categoryName: string;
  /** null when the category has no budget that month. */
  budget: Decimal | null;
  /** Whole-household expenses in the category over the whole calendar month (no partner filter). */
  spent: Decimal;
}

export interface ExpenseTotals {
  total: Decimal;
  byCategory: ReadonlyMap<string, Decimal>;
}

/** Read port for the facts the alert generators need. All sums are whole-household expenses. */
export abstract class AlertFactsReader {
  abstract householdSettings(householdId: string): Promise<HouseholdAlertSettings>;
  /** null when the category isn't this household's. */
  abstract categoryBudgetMonth(householdId: string, categoryId: string, year: number, month: number): Promise<CategoryBudgetMonth | null>;
  /** Expenses with transactionDate in [from, to] (inclusive). */
  abstract expensesBetween(householdId: string, from: string, to: string): Promise<ExpenseTotals>;
  abstract categoryNames(householdId: string, categoryIds: readonly string[]): Promise<ReadonlyMap<string, string>>;
}
