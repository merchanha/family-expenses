import { describe, expect, it } from 'vitest';
import { goalSections, goalSplitLabel, progressBarWidth } from '@/features/savings/domain/goal-display';
import { savingsGoal } from '@/test/fixtures';

describe('goalSections', () => {
  it('sorts active goals by target date, no date last, then by creation', () => {
    const goals = [
      savingsGoal({ id: 'none-old', targetDate: null, createdAt: '2026-01-01T00:00:00.000Z' }),
      savingsGoal({ id: 'late', targetDate: '2028-01-01' }),
      savingsGoal({ id: 'none-new', targetDate: null, createdAt: '2026-06-01T00:00:00.000Z' }),
      savingsGoal({ id: 'soon-new', targetDate: '2027-01-01', createdAt: '2026-05-01T00:00:00.000Z' }),
      savingsGoal({ id: 'soon-old', targetDate: '2027-01-01', createdAt: '2026-02-01T00:00:00.000Z' }),
      savingsGoal({ id: 'done', status: 'COMPLETED' }),
      savingsGoal({ id: 'old', status: 'ARCHIVED' }),
    ];
    const sections = goalSections(goals);
    expect(sections.active.map((g) => g.id)).toEqual(['soon-old', 'soon-new', 'late', 'none-old', 'none-new']);
    expect(sections.completed.map((g) => g.id)).toEqual(['done']);
    expect(sections.archived.map((g) => g.id)).toEqual(['old']);
  });
});

describe('goalSplitLabel', () => {
  it('labels a custom split or the household default', () => {
    expect(goalSplitLabel(60, 50)).toBe('Split 60/40');
    expect(goalSplitLabel(null, 55)).toBe('Default (55/45)');
  });
});

describe('progressBarWidth', () => {
  it('caps the bar at 100 while the text keeps the real %', () => {
    expect(progressBarWidth('112.50')).toBe(100);
    expect(progressBarWidth('37.25')).toBe(37.25);
    expect(progressBarWidth('0.00')).toBe(0);
    expect(progressBarWidth(null)).toBe(0);
  });
});
