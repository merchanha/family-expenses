import { DEFAULT_NOTIFICATION_PREFERENCES, hiddenNotificationTypes } from './notification-preferences';

describe('hiddenNotificationTypes (#27)', () => {
  it('defaults hide nothing', () => {
    expect(DEFAULT_NOTIFICATION_PREFERENCES).toEqual({ budgetAlerts: true, spendingIncreaseAlerts: true });
    expect(hiddenNotificationTypes(DEFAULT_NOTIFICATION_PREFERENCES)).toEqual([]);
  });
  it('each switch hides only its type; SYSTEM is never hidden', () => {
    expect(hiddenNotificationTypes({ budgetAlerts: false, spendingIncreaseAlerts: true })).toEqual(['BUDGET_THRESHOLD']);
    expect(hiddenNotificationTypes({ budgetAlerts: true, spendingIncreaseAlerts: false })).toEqual(['SPENDING_INCREASE']);
    expect(hiddenNotificationTypes({ budgetAlerts: false, spendingIncreaseAlerts: false })).toEqual(['BUDGET_THRESHOLD', 'SPENDING_INCREASE']);
  });
});
