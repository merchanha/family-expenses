import Decimal from 'decimal.js';
import { calculateGoalFigures, deriveGoalStatus, isFutureContributionDate, sumContributions } from './goal-progress';

const d = (v: string) => new Decimal(v);

describe('calculateGoalFigures (BUSINESS_RULES §5 rule 10, #36)', () => {
  it('progress = current / target × 100 and remaining = target − current', () => {
    const f = calculateGoalFigures(d('2500.00'), d('10000.00'));
    expect(f.progressPercent.toFixed(2)).toBe('25.00');
    expect(f.remaining.toFixed(2)).toBe('7500.00');
  });

  it('rounds half-up to 2 dp', () => {
    // 1/8 = 12.5% exactly; 0.12345 → 12.345% → 12.35
    expect(calculateGoalFigures(d('0.12345'), d('1')).progressPercent.toFixed(2)).toBe('12.35');
    // 1/3 → 33.333… → 33.33; 2/3 → 66.666… → 66.67
    expect(calculateGoalFigures(d('1'), d('3')).progressPercent.toFixed(2)).toBe('33.33');
    expect(calculateGoalFigures(d('2'), d('3')).progressPercent.toFixed(2)).toBe('66.67');
    // 24.995 rounds UP to 25.00 (what a milestone sees)
    expect(calculateGoalFigures(d('24.995'), d('100')).progressPercent.toFixed(2)).toBe('25.00');
    expect(calculateGoalFigures(d('24.994'), d('100')).progressPercent.toFixed(2)).toBe('24.99');
  });

  it('may exceed 100 while remaining never goes below 0', () => {
    const f = calculateGoalFigures(d('1500.00'), d('1000.00'));
    expect(f.progressPercent.toFixed(2)).toBe('150.00');
    expect(f.remaining.toFixed(2)).toBe('0.00');
  });

  it('starts at 0 and refuses a non-positive target', () => {
    expect(calculateGoalFigures(d('0'), d('1')).progressPercent.toFixed(2)).toBe('0.00');
    expect(() => calculateGoalFigures(d('0'), d('0'))).toThrow(RangeError);
  });
});

describe('deriveGoalStatus (#33)', () => {
  it('COMPLETED exactly at the target, ACTIVE just below', () => {
    expect(deriveGoalStatus(d('1000.00'), d('1000.00'), false)).toBe('COMPLETED');
    expect(deriveGoalStatus(d('999.99'), d('1000.00'), false)).toBe('ACTIVE');
    expect(deriveGoalStatus(d('1200.00'), d('1000.00'), false)).toBe('COMPLETED');
  });

  it('reverts to ACTIVE when the saved amount drops or the target rises', () => {
    expect(deriveGoalStatus(d('900.00'), d('1000.00'), false)).toBe('ACTIVE');
    expect(deriveGoalStatus(d('1000.00'), d('1000.01'), false)).toBe('ACTIVE');
  });

  it('ARCHIVED is sticky regardless of the figures', () => {
    expect(deriveGoalStatus(d('0'), d('1000.00'), true)).toBe('ARCHIVED');
    expect(deriveGoalStatus(d('5000.00'), d('1000.00'), true)).toBe('ARCHIVED');
  });
});

describe('recompute helpers (#35)', () => {
  it('sums contributions exactly (no float drift)', () => {
    expect(sumContributions([d('0.10'), d('0.20'), d('1000.05')]).toFixed(2)).toBe('1000.35');
    expect(sumContributions([]).toFixed(2)).toBe('0.00');
  });

  it('a date after today is in the future; today is fine', () => {
    expect(isFutureContributionDate('2026-11-30', '2026-11-29')).toBe(true);
    expect(isFutureContributionDate('2026-11-29', '2026-11-29')).toBe(false);
    expect(isFutureContributionDate('2025-01-01', '2026-11-29')).toBe(false);
  });
});
