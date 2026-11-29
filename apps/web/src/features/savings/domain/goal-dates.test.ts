import { describe, expect, it } from 'vitest';
import { addMonthsIso, targetDateDisplay } from '@/features/savings/domain/goal-dates';

describe('addMonthsIso', () => {
  it('adds months and years for the quick chips', () => {
    expect(addMonthsIso('2026-11-29', 6)).toBe('2027-05-29');
    expect(addMonthsIso('2026-11-29', 12)).toBe('2027-11-29');
  });

  it('clamps to the last day of shorter months', () => {
    expect(addMonthsIso('2026-08-31', 6)).toBe('2027-02-28');
    expect(addMonthsIso('2027-08-31', 6)).toBe('2028-02-29');
  });
});

describe('targetDateDisplay', () => {
  const TODAY = '2026-11-29';

  it('is null without a target date', () => {
    expect(targetDateDisplay(null, TODAY, false)).toBeNull();
  });

  it('shows the month and whole months left', () => {
    expect(targetDateDisplay('2027-07-31', TODAY, false)).toEqual({ label: 'Target Jul 2027 · 8 months left', passed: false });
    expect(targetDateDisplay('2026-12-29', TODAY, false)).toEqual({ label: 'Target Dec 2026 · 1 month left', passed: false });
  });

  it('switches to days inside the last month', () => {
    expect(targetDateDisplay('2026-12-10', TODAY, false)?.label).toBe('Target Dec 2026 · 11 days left');
    expect(targetDateDisplay('2026-11-30', TODAY, false)?.label).toBe('Target Nov 2026 · 1 day left');
    expect(targetDateDisplay(TODAY, TODAY, false)?.label).toBe('Target Nov 2026 · due today');
  });

  it('flags a past target date unless the goal is completed', () => {
    expect(targetDateDisplay('2026-11-28', TODAY, false)).toEqual({ label: 'Target date passed', passed: true });
    expect(targetDateDisplay('2026-11-28', TODAY, true)).toEqual({ label: 'Target Nov 2026', passed: false });
  });
});
