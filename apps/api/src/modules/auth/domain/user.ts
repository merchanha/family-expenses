import type { Locale } from '@tandem/shared';

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  locale: Locale;
  createdAt: Date;
}
