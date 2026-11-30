import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '@/lib/api';
import { i18n } from '@/lib/i18n/i18n';
import { translateKey } from '@/lib/i18n/translate';

interface ValidationIssue {
  path: string | Array<string | number>;
  message: string;
}

function readIssues(body: unknown): ValidationIssue[] {
  if (!body || typeof body !== 'object' || !('issues' in body)) return [];
  const issues = (body as { issues: unknown }).issues;
  if (!Array.isArray(issues)) return [];
  return issues.filter(
    (i): i is ValidationIssue =>
      !!i &&
      typeof i === 'object' &&
      typeof (i as ValidationIssue).message === 'string' &&
      (typeof (i as ValidationIssue).path === 'string' || Array.isArray((i as ValidationIssue).path)),
  );
}

/** "Can't reach Tandem right now…" in the active language. */
export function networkErrorMessage(): string {
  return i18n.t('errors:network');
}

function statusMessage(status: number): string {
  if (status === 429) return i18n.t('errors:tooManyRequests');
  if (status >= 500) return i18n.t('errors:status.http500');
  return translateKey(`errors:status.http${status}`) ?? i18n.t('errors:generic');
}

/**
 * Human-readable message for any failed request, in the active language (PO #63): the translated
 * `ApiErrorCode`, else generic copy for the status. The raw API `message` is never shown.
 */
export function apiErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return i18n.t('errors:generic');
  if (error.status === 0) return networkErrorMessage();
  if (error.code === 'INVALID_RESPONSE') return i18n.t('errors:invalidResponse');
  const byCode = error.code ? translateKey(`errors:codes.${error.code}`) : null;
  return byCode ?? statusMessage(error.status);
}

/** Translated copy for a server-side field issue: the field's "invalid" copy, else the generic one. */
function fieldIssueMessage(path: string): string {
  const field = path.split('.').reverse().find((p) => !/^\d+$/.test(p));
  return (field ? translateKey(`validation:fields.${field}.invalid`) : null) ?? i18n.t('validation:generic.invalid');
}

/**
 * Map an API error onto a react-hook-form form.
 * - 400 `{ issues: [{ path }] }` → `setError` on each known field (translated copy, not the API text).
 * - Anything else (401/404/409/422/5xx/network) → returned as a form-level message.
 * `messages` overrides the copy for a status (already translated by the caller).
 * Returns the form-level message to show, or `null` when every issue was mapped to a field.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
  messages: Partial<Record<number, string>> = {},
): string | null {
  if (!(error instanceof ApiError)) return i18n.t('errors:generic');
  if (error.status === 0) return networkErrorMessage();

  const override = messages[error.status];
  if (override) return override;

  if (error.status === 400) {
    const issues = readIssues(error.body);
    let unmapped = false;
    for (const issue of issues) {
      const path = (Array.isArray(issue.path) ? issue.path.join('.') : issue.path) as Path<T>;
      if (fields.includes(path)) setError(path, { type: 'server', message: fieldIssueMessage(path) });
      else unmapped = true;
    }
    if (issues.length && !unmapped) return null;
  }
  return apiErrorMessage(error);
}

/** Message for a failed action outside a form (delete, toggle). */
export function actionErrorMessage(error: unknown): string {
  return apiErrorMessage(error);
}
