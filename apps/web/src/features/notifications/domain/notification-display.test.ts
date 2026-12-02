import { describe, expect, it } from 'vitest';
import { setTestLanguage } from '@/test/i18n';
import { budgetAlert, goalAlert, spendingAlert } from '@/test/fixtures';
import {
  dayGroup,
  groupByDay,
  notificationLink,
  notificationTone,
  relativeTime,
  unreadBadgeLabel,
} from '@/features/notifications/domain/notification-display';

const TZ = 'America/Argentina/Buenos_Aires'; // UTC−3
const NOW = new Date('2026-11-14T15:00:00.000Z'); // 12:00 on 14 Nov in Buenos Aires

describe('notificationLink', () => {
  it('sends budget alerts to that month of Categories & Budgets', () => {
    expect(notificationLink(budgetAlert({}, { year: 2026, month: 3 }))).toBe('/categories?month=2026-03');
  });

  it('sends category and total spending increases to that month of Financial Progress', () => {
    expect(notificationLink(spendingAlert())).toBe('/progress?month=2026-11');
    expect(notificationLink(spendingAlert({}, { scope: 'CATEGORY', categoryId: 'c1', categoryName: 'Groceries', month: 10 }))).toBe(
      '/progress?month=2026-10',
    );
  });

  it('sends goal milestones to Savings Goals (#40)', () => {
    expect(notificationLink(goalAlert())).toBe('/goals');
  });
});

describe('notificationTone', () => {
  it('uses amber with a text tag for 80% and 90%', () => {
    expect(notificationTone(budgetAlert({}, { threshold: 80 }))).toMatchObject({ tone: 'warning', label: 'Budget 80%' });
    expect(notificationTone(budgetAlert({}, { threshold: 90 }))).toMatchObject({ tone: 'warning', label: 'Budget 90%' });
  });

  it('uses rose for 100%', () => {
    expect(notificationTone(budgetAlert({}, { threshold: 100 }))).toMatchObject({ tone: 'negative', label: 'Budget reached' });
  });

  it('keeps spending increases separate from budget overruns', () => {
    expect(notificationTone(spendingAlert())).toMatchObject({ tone: 'spending', label: 'Spending up' });
  });

  it('uses green for goal milestones, with the milestone in the tag', () => {
    expect(notificationTone(goalAlert({}, { milestone: 25 }))).toMatchObject({ tone: 'positive', label: 'Goal 25%' });
    expect(notificationTone(goalAlert({}, { milestone: 100 }))).toMatchObject({ tone: 'positive', label: 'Goal reached' });
  });
});

describe('unreadBadgeLabel', () => {
  it('hides the badge at zero or while unknown', () => {
    expect(unreadBadgeLabel(0)).toBeNull();
    expect(unreadBadgeLabel(undefined)).toBeNull();
  });

  it('caps at 99+', () => {
    expect(unreadBadgeLabel(7)).toBe('7');
    expect(unreadBadgeLabel(99)).toBe('99');
    expect(unreadBadgeLabel(100)).toBe('99+');
  });
});

describe('dayGroup', () => {
  it('uses calendar days in the household timezone', () => {
    expect(dayGroup('2026-11-14T03:30:00.000Z', TZ, NOW)).toBe('TODAY'); // 00:30 on the 14th locally
    expect(dayGroup('2026-11-14T02:30:00.000Z', TZ, NOW)).toBe('YESTERDAY'); // 23:30 on the 13th locally
    expect(dayGroup('2026-11-12T23:00:00.000Z', TZ, NOW)).toBe('EARLIER');
  });

  it('handles month boundaries', () => {
    const firstOfMonth = new Date('2026-12-01T12:00:00.000Z');
    expect(dayGroup('2026-11-30T12:00:00.000Z', TZ, firstOfMonth)).toBe('YESTERDAY');
  });

  it('groups a newest-first list without reordering it', () => {
    const items = [
      { id: 'a', createdAt: '2026-11-14T14:00:00.000Z' },
      { id: 'b', createdAt: '2026-11-14T10:00:00.000Z' },
      { id: 'c', createdAt: '2026-11-13T10:00:00.000Z' },
      { id: 'd', createdAt: '2026-11-01T10:00:00.000Z' },
    ];
    expect(groupByDay(items, TZ, NOW).map((g) => [g.group, g.items.map((i) => i.id)])).toEqual([
      ['TODAY', ['a', 'b']],
      ['YESTERDAY', ['c']],
      ['EARLIER', ['d']],
    ]);
  });
});

describe('relativeTime', () => {
  it('reads like the design ("2h ago")', () => {
    expect(relativeTime('2026-11-14T14:59:30.000Z', TZ, NOW)).toBe('Just now');
    expect(relativeTime('2026-11-14T14:55:00.000Z', TZ, NOW)).toBe('5m ago');
    expect(relativeTime('2026-11-14T13:00:00.000Z', TZ, NOW)).toBe('2h ago');
    expect(relativeTime('2026-11-11T15:00:00.000Z', TZ, NOW)).toBe('3d ago');
  });

  it('falls back to a short date after a week', () => {
    expect(relativeTime('2026-11-01T15:00:00.000Z', TZ, NOW)).toBe('Nov 1');
  });

  it('reads in Spanish', async () => {
    await setTestLanguage('es');
    expect(relativeTime('2026-11-14T14:59:30.000Z', TZ, NOW)).toBe('Recién');
    expect(relativeTime('2026-11-14T13:00:00.000Z', TZ, NOW)).toBe('hace 2 h');
    expect(relativeTime('2026-11-01T15:00:00.000Z', TZ, NOW)).toBe('1 nov');
    expect(notificationTone(budgetAlert({}, { threshold: 80 }))).toMatchObject({ label: 'Presupuesto 80 %' });
  });
});
