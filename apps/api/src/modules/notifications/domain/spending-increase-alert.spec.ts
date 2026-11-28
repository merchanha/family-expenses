import Decimal from 'decimal.js';
import {
  CATEGORY_SPENDING_INCREASE_RULE as CAT,
  spendingCategoryAlertKey,
  spendingIncreaseToAlert,
  spendingTotalAlertKey,
  TOTAL_SPENDING_INCREASE_RULE as TOTAL,
} from './spending-increase-alert';

const d = (v: string) => new Decimal(v);

describe('spendingIncreaseToAlert — category rule (≥ 25.00% and Δ ≥ 20000.00)', () => {
  it('previous = 0 → never alerts (variation is null)', () => {
    expect(spendingIncreaseToAlert(d('500000'), d('0'), CAT)).toBeNull();
  });

  it('fires exactly at both minimums: 100000 → 125000 (25.00%, Δ 25000)', () => {
    expect(spendingIncreaseToAlert(d('125000'), d('100000'), CAT)).toEqual(d('25.00'));
  });

  it('percent just under 25.00 (rounded) → no alert', () => {
    // 124994 / 100000 → 24.994% → 24.99
    expect(spendingIncreaseToAlert(d('124994'), d('100000'), CAT)).toBeNull();
  });

  it('percent rounding half-up reaches 25.00: 24.995% → 25.00', () => {
    expect(spendingIncreaseToAlert(d('124995'), d('100000'), CAT)).toEqual(d('25.00'));
  });

  it('absolute floor blocks early-month noise: 3000 vs 1000 is +200% but Δ 2000', () => {
    expect(spendingIncreaseToAlert(d('3000'), d('1000'), CAT)).toBeNull();
  });

  it('Δ exactly 20000.00 fires; 19999.99 does not', () => {
    expect(spendingIncreaseToAlert(d('60000.00'), d('40000.00'), CAT)).toEqual(d('50.00'));
    expect(spendingIncreaseToAlert(d('59999.99'), d('40000.00'), CAT)).toBeNull();
  });

  it('a decrease never alerts', () => {
    expect(spendingIncreaseToAlert(d('10000'), d('100000'), CAT)).toBeNull();
  });
});

describe('spendingIncreaseToAlert — total rule (≥ 15.00% and Δ ≥ 50000.00)', () => {
  it('fires at 15.00% with Δ 60000', () => {
    expect(spendingIncreaseToAlert(d('460000'), d('400000'), TOTAL)).toEqual(d('15.00'));
  });
  it('14.99% → no alert', () => {
    expect(spendingIncreaseToAlert(d('459960'), d('400000'), TOTAL)).toBeNull();
  });
  it('15% but Δ < 50000 → no alert', () => {
    expect(spendingIncreaseToAlert(d('230000'), d('200000'), TOTAL)).toBeNull();
  });
});

describe('dedupe keys', () => {
  it('spending:{categoryId}:{YYYY-MM} and spending:total:{YYYY-MM}', () => {
    expect(spendingCategoryAlertKey('cat1', 2026, 11)).toBe('spending:cat1:2026-11');
    expect(spendingTotalAlertKey(2027, 1)).toBe('spending:total:2027-01');
  });
});
