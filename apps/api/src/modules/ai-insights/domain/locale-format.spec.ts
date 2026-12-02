import { sampleContext } from '../__tests__/fixtures';
import { moneyFiguresOf } from './finance-context';
import { formatMoney, formatPercent, formatPoints, localizeFigures } from './locale-format';

/** es-AR / en-US currency formats use non-breaking spaces; compare on normal spaces. */
const plain = (s: string | null) => (s ?? '').replace(/ /g, ' ');

describe('locale formats for the Co-pilot (P7 #64, FOR-114)', () => {
  it('money from decimal strings, no float drift', () => {
    expect(plain(formatMoney('1234567.50', 'ARS', 'ES'))).toBe('$ 1.234.567,50');
    expect(plain(formatMoney('-20000.00', 'ARS', 'ES'))).toBe('-$ 20.000,00');
    expect(plain(formatMoney('123456789012.35', 'ARS', 'EN'))).toBe('ARS 123,456,789,012.35');
    expect(plain(formatMoney('0.00', 'ARS', 'EN'))).toBe('ARS 0.00');
  });

  it('percentages: "85,71 %" in es-AR (FOR-114), "85.71%" in en-US; points as "pp"', () => {
    expect(plain(formatPercent('85.71', 'ES'))).toBe('85,71 %');
    expect(formatPercent('85.71', 'EN')).toBe('85.71%');
    expect(plain(formatPoints('-6.47', 'ES'))).toBe('-6,47 pp');
    expect(plain(formatPoints('-6.47', 'EN'))).toBe('-6.47 pp');
  });

  it('localizes every money and % figure of the context and nothing else', () => {
    const raw = sampleContext();
    const es = localizeFigures(raw, 'ES');
    expect(plain(es.totals.income)).toBe('$ 500.000,00');
    expect(plain(es.totals.savingsRatePercent)).toBe('63,53 %');
    expect(plain(es.expenseCategories[0].remaining)).toBe('-$ 20.000,00');
    expect(es.expenseCategories[1].budget).toBeNull();
    expect(es.expenseCategories[1].utilizationPercent).toBeNull();
    expect(plain(es.comparison.savingsRatePercent.changePoints)).toBe('-6,47 pp');
    expect(plain(es.savingsGoals[0].progressPercent)).toBe('25,00 %');
    expect(plain(es.recentTransactions.items[1].amount)).toBe('$ 62.345,50');
    // Non-figures are untouched.
    expect(es.period).toEqual(raw.period);
    expect(es.totals.transactionCount).toBe(3);
    expect(es.recentTransactions.items[0].description).toBe('Dinner');

    const en = localizeFigures(raw, 'EN');
    expect(plain(en.comparison.totalSpending.changeAmount)).toBe('ARS 32,345.50');
    expect(en.comparison.netCashFlowBuffer.changePercent).toBe('-9.24%');
    // The raw context (used for grounding) is not mutated.
    expect(moneyFiguresOf(raw)).toContain('500000.00');
    expect(raw.totals.income).toBe('500000.00');
  });
});
