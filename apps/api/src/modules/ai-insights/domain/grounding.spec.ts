import { moneyAmountsIn, parseAmount, ungroundedAmounts } from './grounding';

describe('grounding check (#51 rule 3)', () => {
  it('parses es-AR, en and plain amounts', () => {
    expect(parseAmount('1.234,50')?.toFixed(2)).toBe('1234.50');
    expect(parseAmount('1,234.50')?.toFixed(2)).toBe('1234.50');
    expect(parseAmount('120.000')?.toFixed(2)).toBe('120000.00');
    expect(parseAmount('120,000')?.toFixed(2)).toBe('120000.00');
    expect(parseAmount('1234.5')?.toFixed(2)).toBe('1234.50');
    expect(parseAmount('42')?.toFixed(2)).toBe('42.00');
  });

  it('finds currency-marked and plain 2-decimal amounts, not percentages, dates or counts', () => {
    const text = 'Restaurants: $ 120.000,00 (120.00% of budget, 33.33 percent more). ARS 62345.50 and 500000.00 ARS. ' +
      'On 2026-11-20 you made 3 transactions; savings rate fell 6.47 points. Total 317,654.50.';
    expect(moneyAmountsIn(text).sort()).toEqual(['120000.00', '317654.50', '500000.00', '62345.50'].sort());
  });

  it('negative and signed amounts compare by absolute value', () => {
    expect(ungroundedAmounts('You are $ -20.000,00 over, -$20,000.00 in total', ['-20000.00'])).toEqual([]);
  });

  it('accepts only amounts present in the data', () => {
    const allowed = ['120000.00', '62345.50'];
    expect(ungroundedAmounts('Restaurants were $ 120.000,00 and groceries $62,345.50.', allowed)).toEqual([]);
    expect(ungroundedAmounts('That saves you $ 12.000,00 a month.', allowed)).toEqual(['12000.00']);
    // Rounded figures are new figures too.
    expect(ungroundedAmounts('About $ 120.001 on dining.', allowed)).toEqual(['120001.00']);
    expect(ungroundedAmounts('Nothing spent: $ 0,00.', allowed)).toEqual([]);
  });

  it('a text with no amounts is grounded', () => {
    expect(ungroundedAmounts('You could consider trimming dining by 10%. You decide.', [])).toEqual([]);
  });
});
