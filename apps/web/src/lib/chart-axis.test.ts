import { afterEach, describe, expect, it } from 'vitest';
import { moneyAxisWidth } from '@/lib/chart-axis';
import { resetTestLanguage, setTestLanguage } from '@/test/i18n';

describe('moneyAxisWidth', () => {
  afterEach(async () => {
    await resetTestLanguage();
  });

  it('gives English labels with the currency code more room than the old fixed 56px (FOR-140)', () => {
    // "ARS 2.5M" was clipped to "RS 2.6M" at 56px.
    expect(moneyAxisWidth(['0.00', '1729067.39', '2500000.00'], 'ARS')).toBeGreaterThan(56);
  });

  it('sizes from the largest absolute value and adds room for a minus sign', () => {
    const positive = moneyAxisWidth(['2500000.00'], 'ARS');
    expect(moneyAxisWidth(['-2500000.00', '100.00'], 'ARS')).toBeGreaterThan(positive);
    expect(moneyAxisWidth(['100.00', '2500000.00'], 'ARS')).toBe(positive);
  });

  it('Spanish compact labels are shorter, so they need no more room than English ones', async () => {
    const en = moneyAxisWidth(['2500000.00'], 'ARS');
    await setTestLanguage('es');
    expect(moneyAxisWidth(['2500000.00'], 'ARS')).toBeLessThanOrEqual(en);
  });

  it('stays within sensible bounds for empty and huge series', () => {
    expect(moneyAxisWidth([], 'ARS')).toBeGreaterThanOrEqual(48);
    expect(moneyAxisWidth(['999999999999.99'], 'ARS')).toBeLessThanOrEqual(104);
  });
});
