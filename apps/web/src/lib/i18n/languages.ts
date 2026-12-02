import { DEFAULT_LOCALE, Locale } from '@tandem/shared';

/** UI languages (P7). Spanish is the default. */
export const APP_LANGUAGES = ['es', 'en'] as const;
export type AppLanguage = (typeof APP_LANGUAGES)[number];
export const DEFAULT_LANGUAGE: AppLanguage = 'es';

/** Intl locale per language: money, numbers and dates follow the language (currency stays ARS). */
export const LOCALE_TAGS: Record<AppLanguage, string> = { es: 'es-AR', en: 'en-US' };

/** Saved choice for the signed-out pages and the next visit (PO #60). Not a security concern. */
export const LANGUAGE_STORAGE_KEY = 'tandem:locale';

export function isAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && (APP_LANGUAGES as readonly string[]).includes(value);
}

/** Account `locale` ("ES" | "EN") → UI language. */
export function languageFromLocale(locale: Locale | null | undefined): AppLanguage {
  return locale === Locale.EN ? 'en' : 'es';
}

/** UI language → account `locale`. */
export function localeFromLanguage(language: AppLanguage): Locale {
  return language === 'en' ? Locale.EN : DEFAULT_LOCALE;
}

export function readStoredLanguage(): AppLanguage | null {
  try {
    const value = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return isAppLanguage(value) ? value : null;
  } catch {
    return null;
  }
}

export function storeLanguage(language: AppLanguage): void {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Private mode / blocked storage: the account locale still applies after sign-in.
  }
}
