import { DEFAULT_NOTIFICATION_PREFERENCES, hiddenNotificationTypes } from './notification-preferences';

describe('hiddenNotificationTypes (#27)', () => {
  it('defaults hide nothing', () => {
    expect(DEFAULT_NOTIFICATION_PREFERENCES).toEqual({ budgetAlerts: true, spendingIncreaseAlerts: true, goalAlerts: true });
    expect(hiddenNotificationTypes(DEFAULT_NOTIFICATION_PREFERENCES)).toEqual([]);
  });
  it('each switch hides only its type; SYSTEM is never hidden', () => {
    expect(hiddenNotificationTypes({ budgetAlerts: false, spendingIncreaseAlerts: true, goalAlerts: true })).toEqual(['BUDGET_THRESHOLD']);
    expect(hiddenNotificationTypes({ budgetAlerts: true, spendingIncreaseAlerts: false, goalAlerts: true })).toEqual(['SPENDING_INCREASE']);
    expect(hiddenNotificationTypes({ budgetAlerts: false, spendingIncreaseAlerts: false, goalAlerts: true })).toEqual(['BUDGET_THRESHOLD', 'SPENDING_INCREASE']);
    expect(hiddenNotificationTypes({ budgetAlerts: true, spendingIncreaseAlerts: true, goalAlerts: false })).toEqual(['GOAL_MILESTONE']);
  });
});
