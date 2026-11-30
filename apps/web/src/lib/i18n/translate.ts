import { i18n } from '@/lib/i18n/i18n';

/**
 * Translate a key built at runtime (an error code, a Zod issue kind). Typed `t` only accepts known
 * literal keys, so dynamic ones go through here; `null` when the key doesn't exist.
 */
export function translateKey(key: string, options: Record<string, unknown> = {}): string | null {
  if (!i18n.exists(key, options)) return null;
  return i18n.t(key as never, options as never) as unknown as string;
}
