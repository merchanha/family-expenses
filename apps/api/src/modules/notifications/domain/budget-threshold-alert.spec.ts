import Decimal from 'decimal.js';
import { budgetAlertKey, budgetAlertToCreate, reachedBudgetThreshold } from './budget-threshold-alert';

const d = (v: string) => new Decimal(v);

describe('reachedBudgetThreshold (on the rounded 2-dp utilization, #21/#24)', () => {
  it.each([
    ['0.00', null],
    ['79.99', null],
    ['80.00', 80],
    ['89.99', 80],
    ['90.00', 90],
    ['99.99', 90],
    ['100.00', 100],
    ['250.00', 100],
  ])('%s%% → %s', (u, expected) => {
    expect(reachedBudgetThreshold(d(u))).toBe(expected);
  });
});

describe('budgetAlertToCreate', () => {
  it('uses the rounded value: 159.99 / 200 = 79.995% → 80.00 → 80', () => {
    expect(budgetAlertToCreate(d('159.99'), d('200.00'), [])).toEqual({ threshold: 80, utilization: d('80.00') });
  });

  it('just under the rounding boundary stays silent: 159.98 / 200 = 79.99%', () => {
    expect(budgetAlertToCreate(d('159.98'), d('200.00'), [])).toBeNull();
  });

  it('99.994% rounds to 99.99 → 90, not 100; 99.995% rounds to 100.00 → 100', () => {
    expect(budgetAlertToCreate(d('99994'), d('100000.00'), [])?.threshold).toBe(90);
    expect(budgetAlertToCreate(d('99995'), d('100000.00'), [])?.threshold).toBe(100);
  });

  it('multi-threshold jump creates only the highest (70 → 105 → 100)', () => {
    expect(budgetAlertToCreate(d('105.00'), d('100.00'), [])).toEqual({ threshold: 100, utilization: d('105.00') });
  });

  it('85 with 80 sent → 92 creates 90', () => {
    expect(budgetAlertToCreate(d('85.00'), d('100.00'), [80])).toBeNull();
    expect(budgetAlertToCreate(d('92.00'), d('100.00'), [80])?.threshold).toBe(90);
  });

  it('never re-fires the same threshold or anything at or below a sent one', () => {
    expect(budgetAlertToCreate(d('95.00'), d('100.00'), [90])).toBeNull();
    expect(budgetAlertToCreate(d('81.00'), d('100.00'), [100])).toBeNull();
    expect(budgetAlertToCreate(d('150.00'), d('100.00'), [100])).toBeNull();
    // 90 was sent but 80 was skipped by a jump: 80 never fires afterwards.
    expect(budgetAlertToCreate(d('85.00'), d('100.00'), [90])).toBeNull();
  });

  it('100 after only 80 was sent fires 100', () => {
    expect(budgetAlertToCreate(d('100.00'), d('100.00'), [80])?.threshold).toBe(100);
  });

  it('zero spend → nothing', () => {
    expect(budgetAlertToCreate(d('0'), d('100.00'), [])).toBeNull();
  });
});

describe('budgetAlertKey', () => {
  it('is budget:{categoryId}:{YYYY-MM}:{threshold}', () => {
    expect(budgetAlertKey('cat1', 2026, 3, 90)).toBe('budget:cat1:2026-03:90');
  });
});
