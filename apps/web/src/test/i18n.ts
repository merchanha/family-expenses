import { i18n, LANGUAGE_STORAGE_KEY, type AppLanguage } from '@/lib/i18n';

/**
 * Tests render in English by default (set before each test in setup.ts) so assertions read
 * naturally; a test that checks Spanish calls `setTestLanguage('es')` (and, when it goes through
 * the session, uses a fixture user with `locale: 'ES'` — the account language wins after sign-in).
 */
export const TEST_LANGUAGE: AppLanguage = 'en';

export async function setTestLanguage(language: AppLanguage): Promise<void> {
  await i18n.changeLanguage(language);
}

/** Reset to the test default and forget any saved choice. */
export async function resetTestLanguage(): Promise<void> {
  try {
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
  } catch {
    // ignore
  }
  await i18n.changeLanguage(TEST_LANGUAGE);
}
