import { beforeEach, describe, expect, it } from 'vitest';
import { setTestLanguage } from '@/test/i18n';
import { contributionFormDefaults, contributionFormSchema } from '@/features/savings/domain/contribution-form';
import { contribution } from '@/test/fixtures';

const TODAY = '2026-11-29';
const schema = contributionFormSchema(TODAY);
const base = { amount: '50.000', contributionDate: TODAY, contributorId: 'u1', notes: '' };

// These cases type amounts the Spanish way (es-AR, the default language).
beforeEach(() => setTestLanguage('es'));

describe('contributionFormSchema', () => {
  it('normalises the amount and empties notes to null', () => {
    expect(schema.parse(base)).toEqual({ amount: '50000', contributionDate: TODAY, contributorId: 'u1', notes: null });
  });

  it('rejects zero amounts, future dates and a missing contributor', () => {
    expect(schema.safeParse({ ...base, amount: '0,00' }).success).toBe(false);
    expect(schema.safeParse({ ...base, contributionDate: '2026-11-30' }).success).toBe(false);
    expect(schema.safeParse({ ...base, contributionDate: '2026-11-28' }).success).toBe(true);
    expect(schema.safeParse({ ...base, contributorId: '' }).success).toBe(false);
  });
});

describe('contributionFormDefaults', () => {
  it('defaults to today and me, or prefills an existing contribution', () => {
    expect(contributionFormDefaults(null, TODAY, 'u1')).toEqual({ amount: '', contributionDate: TODAY, contributorId: 'u1', notes: '' });
    expect(contributionFormDefaults(contribution(), TODAY, 'u2')).toEqual({
      amount: '125000.00',
      contributionDate: '2026-11-10',
      contributorId: 'u1',
      notes: 'November bonus',
    });
  });
});
