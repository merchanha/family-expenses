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

  it('reads es-AR and en-US with strict grammars, so nothing is ambiguous (P7, FOR-119)', () => {
    // "1.234" is never 1.234: es-AR groups thousands with "."; en-US would need 1–2 decimals.
    expect(parseAmount('1.234')?.toFixed(2)).toBe('1234.00');
    expect(parseAmount('1,23')?.toFixed(2)).toBe('1.23');
    expect(parseAmount('1.23')?.toFixed(2)).toBe('1.23');
    expect(parseAmount('1,234')?.toFixed(2)).toBe('1234.00');
    expect(parseAmount('1.234.567,8')?.toFixed(2)).toBe('1234567.80');
    expect(parseAmount('1,234,567.8')?.toFixed(2)).toBe('1234567.80');
    // Mixed or malformed grouping fits neither grammar.
    for (const bad of ['1.23.4', '12,34,567', '1.234.56', '1,234,56', '1.2345', '1,2345,00']) expect(parseAmount(bad)).toBeNull();
  });

  it('an amount that fits neither format is unverifiable, so it is ungrounded', () => {
    expect(ungroundedAmounts('That was $ 1.23.45 in total.', ['123.45'])).toEqual(['?1.23.45']);
  });

  it('accepts figures as the data block formats them in each language (non-breaking spaces included)', () => {
    const allowed = ['317654.50', '-20000.00', '500000.00'];
    const es = 'Colchón de flujo neto de $\u00a0317.654,50; Restaurants excedido por -$\u00a020.000,00 (120,00\u00a0%).';
    const en = 'Net Cash Flow Buffer of ARS\u00a0317,654.50; Restaurants over by -ARS\u00a020,000.00 (120.00%).';
    expect(ungroundedAmounts(es, allowed)).toEqual([]);
    expect(ungroundedAmounts(en, allowed)).toEqual([]);
    // Percentages and percentage points in both languages are never read as money.
    expect(moneyAmountsIn('Uso del 82,50 %, tasa de ahorro -6,47 pp, 33,33 por ciento, 6,47 puntos. 82.50% and 6.47 points.')).toEqual([]);
  });

  it('rejects invented amounts in both formats', () => {
    const allowed = ['317654.50'];
    expect(ungroundedAmounts('Podrían ahorrar $ 12.000,00 por mes.', allowed)).toEqual(['12000.00']);
    expect(ungroundedAmounts('You could save ARS 12,000.00 a month.', allowed)).toEqual(['12000.00']);
    expect(ungroundedAmounts('Unos 317.654,51 en total.', allowed)).toEqual(['317654.51']);
  });
});
