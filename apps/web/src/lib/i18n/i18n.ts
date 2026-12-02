import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resources } from '@/lib/i18n/resources';
import {
  DEFAULT_LANGUAGE,
  isAppLanguage,
  LOCALE_TAGS,
  readStoredLanguage,
  storeLanguage,
  type AppLanguage,
} from '@/lib/i18n/languages';

/**
 * The app's single i18next instance. Resources are bundled (nothing is fetched at runtime).
 * Start language: the saved choice on this browser, else Spanish. After sign-in the account's
 * `locale` wins (SessionProvider calls `changeLanguage`).
 */
export const i18n = i18next.createInstance();

void i18n.use(initReactI18next).init({
  resources,
  lng: readStoredLanguage() ?? DEFAULT_LANGUAGE,
  // PO #63: a missing key falls back to English, then to the key. Tests assert none are missing.
  fallbackLng: 'en',
  supportedLngs: ['es', 'en'],
  defaultNS: 'common',
  ns: Object.keys(resources.es),
  interpolation: { escapeValue: false }, // React escapes.
  returnNull: false,
  initAsync: false,
});

function syncDocumentLanguage(language: string) {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
}
syncDocumentLanguage(i18n.language);
i18n.on('languageChanged', syncDocumentLanguage);

/** The active UI language. */
export function currentLanguage(): AppLanguage {
  const language = i18n.resolvedLanguage ?? i18n.language;
  return isAppLanguage(language) ? language : DEFAULT_LANGUAGE;
}

/** Intl locale tag for the active language ("es-AR" | "en-US"). */
export function currentLocaleTag(): string {
  return LOCALE_TAGS[currentLanguage()];
}

/** Switch the UI language (re-renders, no reload) and remember it on this browser. */
export async function setAppLanguage(language: AppLanguage): Promise<void> {
  storeLanguage(language);
  if (currentLanguage() !== language) await i18n.changeLanguage(language);
}
