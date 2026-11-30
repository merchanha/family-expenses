import { describe, expect, it } from 'vitest';
import { budgetAlert, goalAlert, spendingAlert } from '@/test/fixtures';
import { setTestLanguage } from '@/test/i18n';
import { alertCopy } from '@/features/notifications/domain/alert-copy';

const flat = (s: string) => s.replace(/\s/g, ' ');

describe('alertCopy (P7-008)', () => {
  it('renders the same budget alert in English for one partner and Spanish for the other', async () => {
    const alert = budgetAlert();
    const en = alertCopy(alert);
    expect(en.title).toBe('Groceries is at 90% of its budget');
    expect(flat(en.description)).toBe('ARS 90,000.00 of ARS 100,000.00 spent in November 2026 (90.00%).');
    await setTestLanguage('es');
    const es = alertCopy(alert);
    expect(es.title).toBe('Groceries está al 90 % de su presupuesto');
    expect(flat(es.description)).toBe('$ 90.000,00 de $ 100.000,00 gastado en noviembre de 2026 (90,00 %).');
  });

  it('renders reached budgets, spending increases and goal milestones', async () => {
    expect(alertCopy(budgetAlert({}, { threshold: 100 })).title).toBe('Groceries has reached its budget');
    const spending = alertCopy(spendingAlert());
    expect(spending.title).toBe('Household spending is up 30.00% vs last month');
    expect(flat(spending.description)).toBe('ARS 260,000.00 on Nov 1–14 vs ARS 200,000.00 on Oct 1–14.');
    expect(alertCopy(spendingAlert({}, { scope: 'CATEGORY', categoryId: 'c1', categoryName: 'Dining' })).title).toBe(
      'Dining spending is up 30.00% vs last month',
    );
    expect(alertCopy(goalAlert()).title).toBe('Emergency fund is 50% funded');
    await setTestLanguage('es');
    expect(flat(alertCopy(spendingAlert()).description)).toBe('$ 260.000,00 del 1–14 nov vs. $ 200.000,00 del 1–14 oct.');
    expect(alertCopy(goalAlert({}, { milestone: 100 })).title).toBe('Emergency fund alcanzó su objetivo');
  });

  it('falls back to the stored English text for value versions or types it does not know (PO #62)', async () => {
    await setTestLanguage('es');
    const unknownVersion = { ...budgetAlert(), metadata: { ...budgetAlert().metadata, version: 2 } } as unknown as ReturnType<typeof budgetAlert>;
    expect(alertCopy(unknownVersion)).toEqual({ title: unknownVersion.title, description: unknownVersion.description });
  });

  it('shows rows created before P7 (no version) as stored English, in any language (PO #62)', async () => {
    await setTestLanguage('es');
    // Values present, but no `version` key at all: a row written before P7.
    const fresh = budgetAlert();
    const { version: _version, currency: _currency, ...values } = fresh.metadata;
    const old = { ...fresh, metadata: values } as typeof fresh;
    expect('version' in old.metadata).toBe(false);
    expect(alertCopy(old)).toEqual({ title: fresh.title, description: fresh.description });
  });
});
