import type { Notification as NotificationRow } from '@prisma/client';
import { hasStructuredValues } from '@tandem/shared';
import { toNotificationResponse } from './notification.mapper';

const row = (over: Partial<NotificationRow>): NotificationRow => ({
  id: 'n1',
  householdId: 'hh',
  userId: null,
  type: 'BUDGET_THRESHOLD',
  title: 'Groceries is at 80% of its budget',
  description: '$ 80.000,00 of $ 100.000,00 spent in November 2026 (80,00%).',
  metadata: null,
  dedupeKey: null,
  createdAt: new Date('2026-11-21T15:00:00.000Z'),
  ...over,
});

describe('toNotificationResponse — structured values (P7, FOR-118)', () => {
  it('lists a pre-P7 row unchanged: no version, so the web shows its English title/description (#62)', () => {
    const legacy = {
      categoryId: 'c1',
      categoryName: 'Groceries',
      year: 2026,
      month: 11,
      threshold: 80,
      utilization: '80.00',
      spent: '80000.00',
      budget: '100000.00',
    };
    const res = toNotificationResponse(row({ metadata: legacy }), false);
    expect(res.metadata).toEqual(legacy);
    expect(hasStructuredValues(res.metadata)).toBe(false);
    expect(res.title).toBe('Groceries is at 80% of its budget');
    expect(res.description).toContain('80.000,00');
  });

  it('lists legacy spending and goal rows too', () => {
    const spending = toNotificationResponse(
      row({
        type: 'SPENDING_INCREASE',
        metadata: {
          scope: 'TOTAL',
          categoryId: null,
          categoryName: null,
          year: 2026,
          month: 11,
          current: '460000.00',
          previous: '400000.00',
          variancePercent: '15.00',
          currentFrom: '2026-11-01',
          currentTo: '2026-11-21',
          previousFrom: '2026-10-01',
          previousTo: '2026-10-21',
        },
      }),
      true,
    );
    expect(spending.metadata).toMatchObject({ scope: 'TOTAL' });
    expect(hasStructuredValues(spending.metadata)).toBe(false);
    const goal = toNotificationResponse(
      row({
        type: 'GOAL_MILESTONE',
        metadata: { goalId: 'g1', goalName: 'Vacation', milestone: 50, progressPercent: '50.00', currentAmount: '500.00', targetAmount: '1000.00' },
      }),
      false,
    );
    expect(goal.metadata).toMatchObject({ milestone: 50 });
    expect(hasStructuredValues(goal.metadata)).toBe(false);
  });

  it('keeps P7 values as written', () => {
    const res = toNotificationResponse(
      row({
        type: 'GOAL_MILESTONE',
        metadata: {
          version: 1,
          currency: 'ARS',
          goalId: 'g1',
          goalName: 'Vacation',
          milestone: 100,
          progressPercent: '120.00',
          currentAmount: '1200.00',
          targetAmount: '1000.00',
        },
      }),
      false,
    );
    expect(res.metadata).toMatchObject({ version: 1, currency: 'ARS', progressPercent: '120.00' });
    expect(hasStructuredValues(res.metadata)).toBe(true);
  });

  it('a newer values version still lists (the web falls back to title/description)', () => {
    const res = toNotificationResponse(
      row({
        type: 'GOAL_MILESTONE',
        metadata: { version: 2, currency: 'ARS', goalId: 'g1', goalName: 'V', milestone: 25, progressPercent: '25.00', currentAmount: '1.00', targetAmount: '4.00' },
      }),
      false,
    );
    expect(res.metadata).toMatchObject({ version: 2 });
    expect(hasStructuredValues(res.metadata)).toBe(false);
  });

  it('SYSTEM rows without values list with title/description only', () => {
    const res = toNotificationResponse(row({ type: 'SYSTEM', title: 'Welcome', description: 'Hi', metadata: null }), false);
    expect(res).toMatchObject({ type: 'SYSTEM', metadata: null, title: 'Welcome' });
  });
});
