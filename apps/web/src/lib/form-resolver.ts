import { zodResolver } from '@hookform/resolvers/zod';
import type { FieldError, FieldErrors } from 'react-hook-form';
import type { z } from '@tandem/shared';
import { translateZodIssue } from '@/lib/i18n/zod-issues';

function isFieldError(value: unknown): value is FieldError {
  return !!value && typeof value === 'object' && 'type' in value && typeof (value as FieldError).type === 'string';
}

/** Replace every field error's message with the translated copy for the first issue at that path. */
function translateErrors(errors: FieldErrors, issues: Map<string, z.ZodIssue>, prefix = ''): void {
  for (const [key, value] of Object.entries(errors)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isFieldError(value)) {
      const issue = issues.get(path);
      if (issue) value.message = translateZodIssue(issue);
    } else if (value && typeof value === 'object') {
      translateErrors(value as FieldErrors, issues, path);
    }
  }
}

/**
 * `zodResolver` with messages in the active language (PO #63). Validation is unchanged (same shared
 * schema the API uses); only the shown message is replaced, chosen by issue kind + field.
 */
export const localizedZodResolver = ((schema: z.ZodTypeAny, schemaOptions?: unknown, resolverOptions?: unknown) => {
  const base = (zodResolver as (...args: unknown[]) => (...a: unknown[]) => Promise<{ values: unknown; errors: FieldErrors }>)(
    schema,
    schemaOptions,
    resolverOptions,
  );
  return async (values: unknown, context: unknown, options: unknown) => {
    const result = await base(values, context, options);
    if (Object.keys(result.errors).length === 0) return result;
    const parsed = await schema.safeParseAsync(values);
    if (!parsed.success) {
      const issues = new Map<string, z.ZodIssue>();
      for (const issue of parsed.error.issues) {
        const path = issue.path.join('.');
        if (!issues.has(path)) issues.set(path, issue);
      }
      translateErrors(result.errors, issues);
    }
    return result;
  };
}) as unknown as typeof zodResolver;
