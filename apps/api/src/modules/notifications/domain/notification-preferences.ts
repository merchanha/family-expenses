import { NotificationType, type NotificationPreferences } from '@tandem/shared';

/** No stored row = every switch on (decisions #27, #40). */
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  budgetAlerts: true,
  spendingIncreaseAlerts: true,
  goalAlerts: true,
};

/**
 * Types hidden from this user's list, filters, unread count and mark-all-read. "Off" only hides;
 * creation is unaffected. SYSTEM (and anything else) can't be turned off.
 */
export function hiddenNotificationTypes(prefs: NotificationPreferences): NotificationType[] {
  const hidden: NotificationType[] = [];
  if (!prefs.budgetAlerts) hidden.push(NotificationType.BUDGET_THRESHOLD);
  if (!prefs.spendingIncreaseAlerts) hidden.push(NotificationType.SPENDING_INCREASE);
  if (!prefs.goalAlerts) hidden.push(NotificationType.GOAL_MILESTONE);
  return hidden;
}
