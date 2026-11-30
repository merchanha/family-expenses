import * as es from '@/lib/i18n/locales/es';
import * as en from '@/lib/i18n/locales/en';

/**
 * Bundled translations, one namespace per feature. Spanish is the source language: every `en`
 * namespace is typed `Messages<typeof es…>`, so a missing or extra key fails the type check, and
 * resources.test.ts checks the same at runtime.
 */
export const resources = {
  es: { ...es },
  en: { ...en },
} as const;

export type Namespace = keyof (typeof resources)['es'];
