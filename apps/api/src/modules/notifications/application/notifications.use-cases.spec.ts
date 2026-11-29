import type { HouseholdContext } from '../../../common/auth/auth-context';
import { FixedClock } from '../../../common/testing/fakes';
import { InMemoryNotificationRepository, InMemoryPreferenceRepository } from '../__tests__/fakes';
import { NotificationNotFoundError } from '../domain/notification.errors';
import { GetNotificationPreferencesUseCase } from './get-notification-preferences.use-case';
import { MarkAllNotificationsReadUseCase } from './mark-all-notifications-read.use-case';
import { MarkNotificationReadUseCase } from './mark-notification-read.use-case';
import { UpdateNotificationPreferencesUseCase } from './update-notification-preferences.use-case';

const ANA: HouseholdContext = { userId: 'ana', householdId: 'hh_a', partnerSlot: 'PARTNER_1', role: 'OWNER' };
const BRUNO: HouseholdContext = { userId: 'bruno', householdId: 'hh_a', partnerSlot: 'PARTNER_2', role: 'MEMBER' };
const CARLA: HouseholdContext = { userId: 'carla', householdId: 'hh_b', partnerSlot: 'PARTNER_1', role: 'OWNER' };

async function setup() {
  const repo = new InMemoryNotificationRepository();
  const prefs = new InMemoryPreferenceRepository();
  const clock = new FixedClock(new Date('2026-12-01T00:00:00.000Z'));
  const add = async (householdId: string, type: 'BUDGET_THRESHOLD' | 'SPENDING_INCREASE', key: string) => {
    await repo.create({ householdId, type, title: 't', description: 'd', dedupeKey: key, metadata: {} as never });
    return repo.rows[repo.rows.length - 1].id;
  };
  const budgetA = await add('hh_a', 'BUDGET_THRESHOLD', 'k1');
  const spendA = await add('hh_a', 'SPENDING_INCREASE', 'k2');
  const otherB = await add('hh_b', 'BUDGET_THRESHOLD', 'k1');
  return {
    repo,
    prefs,
    ids: { budgetA, spendA, otherB },
    markRead: new MarkNotificationReadUseCase(repo, clock),
    markAll: new MarkAllNotificationsReadUseCase(repo, prefs, clock),
    getPrefs: new GetNotificationPreferencesUseCase(prefs),
    savePrefs: new UpdateNotificationPreferencesUseCase(prefs),
  };
}

describe('notifications use cases', () => {
  it('mark read is per user and idempotent', async () => {
    const t = await setup();
    await t.markRead.execute(ANA, t.ids.budgetA);
    await t.markRead.execute(ANA, t.ids.budgetA);
    expect(t.repo.reads).toEqual([{ notificationId: t.ids.budgetA, userId: 'ana', readAt: new Date('2026-12-01T00:00:00.000Z') }]);
  });

  it("another household's notification (or an unknown id) → not found", async () => {
    const t = await setup();
    await expect(t.markRead.execute(ANA, t.ids.otherB)).rejects.toBeInstanceOf(NotificationNotFoundError);
    await expect(t.markRead.execute(CARLA, t.ids.budgetA)).rejects.toBeInstanceOf(NotificationNotFoundError);
    await expect(t.markRead.execute(ANA, 'nope')).rejects.toBeInstanceOf(NotificationNotFoundError);
    expect(t.repo.reads).toHaveLength(0);
  });

  it('a notification addressed to the other partner is not found for me', async () => {
    const t = await setup();
    t.repo.rows.find((r) => r.id === t.ids.budgetA)!.userId = 'bruno';
    await expect(t.markRead.execute(ANA, t.ids.budgetA)).rejects.toBeInstanceOf(NotificationNotFoundError);
    await expect(t.markRead.execute(BRUNO, t.ids.budgetA)).resolves.toBeUndefined();
  });

  it('mark all read counts only newly read, visible, not-hidden ones in my household', async () => {
    const t = await setup();
    await t.markRead.execute(ANA, t.ids.budgetA);
    expect(await t.markAll.execute(ANA)).toBe(1);
    expect(await t.markAll.execute(ANA)).toBe(0);
    // Bruno hides spending alerts: only the budget one is marked.
    await t.savePrefs.execute(BRUNO, { budgetAlerts: true, spendingIncreaseAlerts: false, goalAlerts: true });
    expect(await t.markAll.execute(BRUNO)).toBe(1);
    expect(t.repo.reads.filter((r) => r.userId === 'bruno').map((r) => r.notificationId)).toEqual([t.ids.budgetA]);
  });

  it('preferences default to on, are per user and round-trip', async () => {
    const t = await setup();
    expect(await t.getPrefs.execute(ANA)).toEqual({ budgetAlerts: true, spendingIncreaseAlerts: true, goalAlerts: true });
    await t.savePrefs.execute(ANA, { budgetAlerts: false, spendingIncreaseAlerts: true, goalAlerts: true });
    expect(await t.getPrefs.execute(ANA)).toEqual({ budgetAlerts: false, spendingIncreaseAlerts: true, goalAlerts: true });
    expect(await t.getPrefs.execute(BRUNO)).toEqual({ budgetAlerts: true, spendingIncreaseAlerts: true, goalAlerts: true });
  });
});
