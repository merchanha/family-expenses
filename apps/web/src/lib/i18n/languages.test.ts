import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  languageFromLocale,
  localeFromLanguage,
  readStoredLanguage,
} from '@/lib/i18n';

describe('language helpers (P7-005)', () => {
  it('defaults to Spanish when nothing is saved', () => {
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    expect(readStoredLanguage() ?? DEFAULT_LANGUAGE).toBe('es');
  });

  it('reads only a valid saved choice (PO #60 key tandem:locale)', () => {
    expect(LANGUAGE_STORAGE_KEY).toBe('tandem:locale');
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    expect(readStoredLanguage()).toBe('en');
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'fr');
    expect(readStoredLanguage()).toBeNull();
  });

  it('maps the account locale both ways', () => {
    expect(languageFromLocale('ES')).toBe('es');
    expect(languageFromLocale('EN')).toBe('en');
    expect(languageFromLocale(undefined)).toBe('es');
    expect(localeFromLanguage('en')).toBe('EN');
    expect(localeFromLanguage('es')).toBe('ES');
  });
});
