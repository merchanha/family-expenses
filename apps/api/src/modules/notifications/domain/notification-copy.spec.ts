import { budgetAlertCopy, goalMilestoneCopy, formatAlertMoney, formatAlertPercent, formatDayRange, formatMonthYear, spendingAlertCopy } from './notification-copy';

/** es-AR puts a non-breaking space after "$"; compare on normal spaces for readability. */
const plain = (s: string) => s.replace(/ /g, ' ');

describe('formatting (#29)', () => {
  it('money is es-AR from the decimal string, no float drift', () => {
    expect(plain(formatAlertMoney('85000.00', 'ARS'))).toBe('$ 85.000,00');
    expect(plain(formatAlertMoney('123456789012.35', 'ARS'))).toBe('$ 123.456.789.012,35');
  });
  it('percent is "85,00%"', () => {
    expect(formatAlertPercent('85.00')).toBe('85,00%');
    expect(formatAlertPercent('125.5')).toBe('125,50%');
  });
  it('dates are English', () => {
    expect(formatMonthYear(2026, 11)).toBe('November 2026');
    expect(formatDayRange({ from: '2026-11-01', to: '2026-11-21' })).toBe('Nov 1–21');
    expect(formatDayRange({ from: '2026-11-01', to: '2026-11-01' })).toBe('Nov 1');
    expect(formatDayRange({ from: '2026-10-30', to: '2026-11-02' })).toBe('Oct 30–Nov 2');
  });
});

describe('budgetAlertCopy', () => {
  const base = { categoryName: 'Groceries & Food', year: 2026, month: 11, spent: '85000.00', budget: '100000.00', currency: 'ARS' };
  it('80/90 template', () => {
    const c = budgetAlertCopy({ ...base, threshold: 80, utilization: '85.00' });
    expect(c.title).toBe('Groceries & Food is at 80% of its budget');
    expect(plain(c.description)).toBe('$ 85.000,00 of $ 100.000,00 spent in November 2026 (85,00%).');
  });
  it('100 template', () => {
    const c = budgetAlertCopy({ ...base, threshold: 100, spent: '105000.00', utilization: '105.00' });
    expect(c.title).toBe('Groceries & Food has reached its budget');
    expect(plain(c.description)).toBe('$ 105.000,00 of $ 100.000,00 spent in November 2026 (105,00%).');
  });
});

describe('spendingAlertCopy', () => {
  const base = {
    variancePercent: '35.00',
    current: '135000.00',
    previous: '100000.00',
    currentPeriod: { from: '2026-11-01', to: '2026-11-21' },
    previousPeriod: { from: '2026-10-01', to: '2026-10-21' },
    currency: 'ARS',
  };
  it('category template, never mentions budgets', () => {
    const c = spendingAlertCopy({ ...base, scope: 'CATEGORY', categoryName: 'Dining Out' });
    expect(c.title).toBe('Dining Out spending is up 35,00% vs last month');
    expect(plain(c.description)).toBe('$ 135.000,00 on Nov 1–21 vs $ 100.000,00 on Oct 1–21.');
    expect(`${c.title} ${c.description}`).not.toMatch(/budget|exceed/i);
  });
  it('total template', () => {
    const c = spendingAlertCopy({ ...base, scope: 'TOTAL', categoryName: null });
    expect(c.title).toBe('Household spending is up 35,00% vs last month');
  });
});

describe('goalMilestoneCopy (#40)', () => {
  const base = { goalName: 'Vacation', currentAmount: '76400.00', targetAmount: '100000.00', progressPercent: '76.40', currency: 'ARS' };
  it('25/50/75 template', () => {
    const c = goalMilestoneCopy({ ...base, milestone: 75 });
    expect(c.title).toBe('Vacation is 75% funded');
    expect(plain(c.description)).toBe('$ 76.400,00 of $ 100.000,00 saved (76,40%).');
  });
  it('100 template', () => {
    const c = goalMilestoneCopy({ ...base, milestone: 100, currentAmount: '120000.00', progressPercent: '120.00' });
    expect(c.title).toBe('Vacation reached its target');
    expect(plain(c.description)).toBe('$ 120.000,00 of $ 100.000,00 saved (120,00%).');
  });
});
