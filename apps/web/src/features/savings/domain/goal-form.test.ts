import { beforeEach, describe, expect, it } from 'vitest';
import { setTestLanguage } from '@/test/i18n';
import { goalFormDefaults, goalFormSchema } from '@/features/savings/domain/goal-form';
import { savingsGoal } from '@/test/fixtures';

const base = { name: 'Trip', targetAmount: '1.234,50', targetDate: '', description: '', splitMode: 'DEFAULT' as const, splitPartner1Percent: '' };

// These cases type amounts the Spanish way (es-AR, the default language).
beforeEach(() => setTestLanguage('es'));

describe('goalFormSchema', () => {
  it('normalises es-AR money to a string and maps empty optionals to null', () => {
    expect(goalFormSchema.parse(base)).toEqual({ name: 'Trip', targetAmount: '1234.50', targetDate: null, description: null, splitPartner1Percent: null });
  });

  it('maps the split choice', () => {
    expect(goalFormSchema.parse({ ...base, splitMode: 'EVEN' }).splitPartner1Percent).toBe(50);
    expect(goalFormSchema.parse({ ...base, splitMode: 'CUSTOM', splitPartner1Percent: '70' }).splitPartner1Percent).toBe(70);
    expect(goalFormSchema.safeParse({ ...base, splitMode: 'CUSTOM', splitPartner1Percent: '101' }).success).toBe(false);
    expect(goalFormSchema.safeParse({ ...base, splitMode: 'CUSTOM', splitPartner1Percent: '12.5' }).success).toBe(false);
  });

  it('requires a name and a target above zero', () => {
    expect(goalFormSchema.safeParse({ ...base, name: '  ' }).success).toBe(false);
    expect(goalFormSchema.safeParse({ ...base, targetAmount: '0' }).success).toBe(false);
    expect(goalFormSchema.safeParse({ ...base, name: 'x'.repeat(81) }).success).toBe(false);
  });

  it('allows a past target date', () => {
    expect(goalFormSchema.parse({ ...base, targetDate: '2020-01-01' }).targetDate).toBe('2020-01-01');
  });
});

describe('goalFormDefaults', () => {
  it('prefills an existing goal, recognising 50/50', () => {
    expect(goalFormDefaults(savingsGoal({ splitPartner1Percent: 50 }))).toMatchObject({ splitMode: 'EVEN', splitPartner1Percent: '' });
    expect(goalFormDefaults(savingsGoal({ splitPartner1Percent: 65 }))).toMatchObject({ splitMode: 'CUSTOM', splitPartner1Percent: '65' });
    expect(goalFormDefaults(savingsGoal({ description: null, targetDate: null }))).toMatchObject({ description: '', targetDate: '', splitMode: 'DEFAULT' });
  });

  it('pre-fills the target with a decimal comma in Spanish and a dot in English', async () => {
    const prefill = goalFormDefaults(savingsGoal({ targetAmount: '98765432.10' }));
    expect(prefill.targetAmount).toBe('98765432,10');
    expect(goalFormSchema.parse(prefill).targetAmount).toBe('98765432.10');
    await setTestLanguage('en');
    expect(goalFormDefaults(savingsGoal({ targetAmount: '98765432.10' })).targetAmount).toBe('98765432.10');
  });
});
