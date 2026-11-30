import type { z } from '@tandem/shared';
import { translateKey } from '@/lib/i18n/translate';

type IssueKind = 'required' | 'tooShort' | 'tooLong' | 'min' | 'greaterThan' | 'max' | 'lessThan' | 'email' | 'format' | 'choose' | 'invalid';

function kindOf(issue: z.ZodIssue): { kind: IssueKind; params: Record<string, unknown> } {
  switch (issue.code) {
    case 'invalid_type':
      return { kind: issue.received === 'undefined' || issue.received === 'null' ? 'required' : 'invalid', params: {} };
    case 'too_small': {
      const min = Number(issue.minimum);
      if (issue.type === 'string') return { kind: min <= 1 ? 'required' : 'tooShort', params: { min } };
      if (issue.type === 'number' || issue.type === 'bigint') return { kind: issue.inclusive ? 'min' : 'greaterThan', params: { min } };
      return { kind: 'required', params: { min } };
    }
    case 'too_big': {
      const max = Number(issue.maximum);
      if (issue.type === 'string') return { kind: 'tooLong', params: { max } };
      return { kind: issue.inclusive ? 'max' : 'lessThan', params: { max } };
    }
    case 'invalid_string':
      return { kind: issue.validation === 'email' ? 'email' : 'format', params: {} };
    case 'invalid_enum_value':
    case 'invalid_union':
    case 'invalid_literal':
      return { kind: 'choose', params: {} };
    default:
      return { kind: 'invalid', params: {} };
  }
}

/**
 * The message to show for a Zod issue, in the active language (PO #63): a web-only rule whose
 * message is a `validation:` key → that key; otherwise the issue kind for this field
 * (`validation:fields.<field>.<kind>`), else the generic copy for the kind.
 */
export function translateZodIssue(issue: z.ZodIssue): string {
  if (issue.code === 'custom' && issue.message.startsWith('validation:')) {
    const own = translateKey(issue.message);
    if (own) return own;
  }
  const field = [...issue.path].reverse().find((p): p is string => typeof p === 'string');
  const { kind, params } = kindOf(issue);
  return (
    (field ? translateKey(`validation:fields.${field}.${kind}`, params) : null) ??
    translateKey(`validation:generic.${kind}`, params) ??
    translateKey('validation:generic.invalid')!
  );
}
