import type { ApiErrorCode } from '@tandem/shared';

/**
 * Base class for domain/application errors. Carries a semantic `kind` (never an HTTP status);
 * AllExceptionsFilter maps kinds to HTTP. `code` goes to the response `error` field.
 */
export type DomainErrorKind =
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'BUSINESS_RULE'
  | 'FORBIDDEN'
  | 'UNAUTHENTICATED'
  | 'LIMIT_REACHED'
  | 'BAD_UPSTREAM_OUTPUT'
  | 'UNAVAILABLE';

export abstract class DomainError extends Error {
  abstract readonly kind: DomainErrorKind;
  constructor(
    message: string,
    readonly code: ApiErrorCode,
    /** Extra string fields for the response body (e.g. `resetsAt` on a 429). Never secrets or PII. */
    readonly details?: Readonly<Record<string, string>>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends DomainError {
  readonly kind = 'NOT_FOUND' as const;
}
export class ConflictError extends DomainError {
  readonly kind = 'CONFLICT' as const;
}
export class BusinessRuleError extends DomainError {
  readonly kind = 'BUSINESS_RULE' as const;
}
export class ForbiddenError extends DomainError {
  readonly kind = 'FORBIDDEN' as const;
}
export class UnauthenticatedError extends DomainError {
  readonly kind = 'UNAUTHENTICATED' as const;
}
/** A quota of the caller's household is used up (429). */
export class LimitReachedError extends DomainError {
  readonly kind = 'LIMIT_REACHED' as const;
}
/** An upstream service answered, but with output we can't use (502). */
export class BadUpstreamOutputError extends DomainError {
  readonly kind = 'BAD_UPSTREAM_OUTPUT' as const;
}
/** A dependency isn't configured or isn't reachable right now (503). */
export class UnavailableError extends DomainError {
  readonly kind = 'UNAVAILABLE' as const;
}
