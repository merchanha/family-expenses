import 'i18next';
import type { resources } from '@/lib/i18n/resources';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    // Keys are checked against Spanish, the source language.
    resources: (typeof resources)['es'];
    returnNull: false;
  }
}
