import { beforeEach, describe, expect, it } from 'vitest';
import { setTestLanguage } from '@/test/i18n';
import { formatMoney, formatMoneyCompact, formatPercent, normalizeMoneyInput, toMoneyInput } from '@/lib/money';

const norm = (s: string) => s.replace(/\s/g, ' ');

describe('formatMoney (Spanish, the default language: unchanged es-AR output)', () => {
  beforeEach(() => setTestLanguage('es'));

  it('formats decimal strings as ARS by default', () => {
    expect(norm(formatMoney('1234.5'))).toBe('$ 1.234,50');
  });
  it('keeps precision beyond float range (no Number conversion)', () => {
    expect(norm(formatMoney('999999999999.99'))).toBe('$ 999.999.999.999,99');
  });
  it('formats zero and negative values', () => {
    expect(norm(formatMoney('0'))).toBe('$ 0,00');
    expect(norm(formatMoney('-15.2'))).toBe('-$ 15,20');
  });
  it('rejects non-decimal input', () => {
    expect(() => formatMoney('12,50')).toThrow();
  });
});

describe('formatMoney (English: en-US, still ARS — PO #64)', () => {
  it('follows the active language', () => {
    expect(norm(formatMoney('1234.5'))).toBe('ARS 1,234.50');
    expect(norm(formatMoney('-15.2'))).toBe('-ARS 15.20');
    expect(norm(formatMoney('999999999999.99'))).toBe('ARS 999,999,999,999.99');
  });

  it('accepts an explicit locale', () => {
    expect(norm(formatMoney('1234.5', { locale: 'es-AR' }))).toBe('$ 1.234,50');
  });
});

describe('normalizeMoneyInput (Spanish input)', () => {
  beforeEach(() => setTestLanguage('es'));

  it.each([
    ['1.234,50', '1234.50'],
    ['128,5', '128.5'],
    ['$ 1.234', '1234'],
    ['1.234.567,89', '1234567.89'],
    ['1.234.567', '1234567'],
    ['128.50', '128.50'],
    ['  42 ', '42'],
    ['', ''],
  ])('%s → %s', (input, expected) => {
    expect(normalizeMoneyInput(input)).toBe(expected);
  });
  it('leaves ambiguous garbage for the schema to reject', () => {
    expect(normalizeMoneyInput('1,2,3')).toBe('1,2,3');
    expect(normalizeMoneyInput('abc')).toBe('abc');
  });
});

describe('normalizeMoneyInput (English input)', () => {
  it.each([
    ['1,234.50', '1234.50'],
    ['1,234,567.89', '1234567.89'],
    ['128.5', '128.5'],
    ['ARS 1,234', '1234'],
    ['42', '42'],
    ['', ''],
  ])('%s → %s', (input, expected) => {
    expect(normalizeMoneyInput(input)).toBe(expected);
  });

  it('leaves a comma decimal for the schema to reject', () => {
    expect(normalizeMoneyInput('128,5')).toBe('128,5');
  });
});

describe('toMoneyInput (pre-filling money inputs, PO #64/#76)', () => {
  it('uses the decimal comma in Spanish, with no thousands separators, and round-trips', () => {
    expect(toMoneyInput('4400369.82', 'es-AR')).toBe('4400369,82');
    expect(toMoneyInput('800', 'es-AR')).toBe('800');
    expect(normalizeMoneyInput(toMoneyInput('4400369.82', 'es-AR'), 'es-AR')).toBe('4400369.82');
  });

  it('keeps the wire string in English and leaves non-decimals alone', () => {
    expect(toMoneyInput('4400369.82', 'en-US')).toBe('4400369.82');
    expect(toMoneyInput('', 'es-AR')).toBe('');
  });
});

describe('formatPercent', () => {
  it('formats API percentage strings in es-AR', async () => {
    await setTestLanguage('es');
    expect(norm(formatPercent('82.5'))).toBe('82,50 %');
    expect(norm(formatPercent('-12.30'))).toBe('-12,30 %');
    expect(formatPercent(null)).toBe('No disponible');
  });
  it('formats API percentage strings in en-US', () => {
    expect(formatPercent('82.5')).toBe('82.50%');
    expect(formatPercent('-12.30')).toBe('-12.30%');
  });
  it('shows "Not available" for null (zero denominator)', () => {
    expect(formatPercent(null)).toBe('Not available');
  });
});

describe('formatMoneyCompact', () => {
  it('shortens large ARS amounts for chart axes', async () => {
    expect(formatMoneyCompact('1250000.00')).toMatch(/1\.3M/);
    await setTestLanguage('es');
    expect(formatMoneyCompact('1250000.00').replace(/\s/g, ' ')).toMatch(/1,3\s?M/);
    expect(formatMoneyCompact('0.00')).toContain('0');
  });

  it('puts one non-breaking space after "$" for every es-AR value (PO #65)', async () => {
    await setTestLanguage('es');
    expect(formatMoneyCompact('0.00')).toBe('$\u00a00');
    expect(formatMoneyCompact('150000.00')).toMatch(/^\$\u00a0150\s?k$/i);
    expect(formatMoneyCompact('1250000.00')).toMatch(/^\$\u00a01,[23]\s?M$/);
    expect(formatMoneyCompact('-2000.00')).toMatch(/^-\$\u00a02\s?k$/i);
  });

  it('leaves en-US as the browser renders it', () => {
    expect(formatMoneyCompact('0.00')).toBe(new Intl.NumberFormat('en-US', { style: 'currency', currency: 'ARS', notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(0));
  });

  it('rejects non-decimal input', () => {
    expect(() => formatMoneyCompact('abc')).toThrow();
  });
});
