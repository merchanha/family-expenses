import { z } from 'zod';

/**
 * Machine-readable codes sent in the `error` field of EVERY API error body, so the web can branch on
 * them (e.g. route to onboarding on HOUSEHOLD_REQUIRED) and translate them (P7, FOR-120). The English
 * `message` stays as a fallback. Codes are stable: never rename or reuse one.
 */
export const ApiErrorCode = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  INVALID_REFRESH_TOKEN: 'INVALID_REFRESH_TOKEN',
  CSRF_HEADER_MISSING: 'CSRF_HEADER_MISSING',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  INVALID_RESET_TOKEN: 'INVALID_RESET_TOKEN',
  /** Authenticated user has no household yet → onboarding (create household or accept invite). */
  HOUSEHOLD_REQUIRED: 'HOUSEHOLD_REQUIRED',
  ALREADY_IN_HOUSEHOLD: 'ALREADY_IN_HOUSEHOLD',
  HOUSEHOLD_FULL: 'HOUSEHOLD_FULL',
  OWNER_ONLY: 'OWNER_ONLY',
  INVITE_NOT_FOUND: 'INVITE_NOT_FOUND',
  INVITE_NOT_USABLE: 'INVITE_NOT_USABLE',
  INVITE_EMAIL_MISMATCH: 'INVITE_EMAIL_MISMATCH',
  CANNOT_INVITE_SELF: 'CANNOT_INVITE_SELF',
  CATEGORY_NOT_FOUND: 'CATEGORY_NOT_FOUND',
  CATEGORY_NAME_TAKEN: 'CATEGORY_NAME_TAKEN',
  /** Payload categoryId is unknown or belongs to another household (422). */
  INVALID_CATEGORY: 'INVALID_CATEGORY',
  CATEGORY_INACTIVE: 'CATEGORY_INACTIVE',
  CATEGORY_TYPE_MISMATCH: 'CATEGORY_TYPE_MISMATCH',
  PAID_BY_NOT_MEMBER: 'PAID_BY_NOT_MEMBER',
  TRANSACTION_NOT_FOUND: 'TRANSACTION_NOT_FOUND',
  INVALID_CURSOR: 'INVALID_CURSOR',
  BUDGET_NOT_FOUND: 'BUDGET_NOT_FOUND',
  /** Budgets exist only for EXPENSE categories (422). */
  BUDGET_CATEGORY_NOT_EXPENSE: 'BUDGET_CATEGORY_NOT_EXPENSE',
  /** Financial Progress cannot be anchored on a month after the current one (422). */
  FUTURE_PERIOD: 'FUTURE_PERIOD',
  NOTIFICATION_NOT_FOUND: 'NOTIFICATION_NOT_FOUND',
  SAVINGS_GOAL_NOT_FOUND: 'SAVINGS_GOAL_NOT_FOUND',
  CONTRIBUTION_NOT_FOUND: 'CONTRIBUTION_NOT_FOUND',
  /** A goal with contributions cannot be deleted; archive it instead (409, #34). */
  SAVINGS_GOAL_HAS_CONTRIBUTIONS: 'SAVINGS_GOAL_HAS_CONTRIBUTIONS',
  /** Contributions of an archived goal are read-only (422, #35). */
  SAVINGS_GOAL_ARCHIVED: 'SAVINGS_GOAL_ARCHIVED',
  /** contributionDate after today in the household timezone (422, #35). */
  CONTRIBUTION_DATE_IN_FUTURE: 'CONTRIBUTION_DATE_IN_FUTURE',
  CONTRIBUTOR_NOT_MEMBER: 'CONTRIBUTOR_NOT_MEMBER',
  /** The household's daily Co-pilot allowance is used up (429, body has `resetsAt`, #46). */
  AI_LIMIT_REACHED: 'AI_LIMIT_REACHED',
  /** No usable AI provider, or the provider failed / timed out (503, #55). */
  AI_UNAVAILABLE: 'AI_UNAVAILABLE',
  /** The provider's summary was invalid or cited unverifiable figures (502, #48, #51). */
  AI_INVALID_OUTPUT: 'AI_INVALID_OUTPUT',
  /** A month with no transactions has nothing to summarize (422, #48). */
  AI_NOTHING_TO_SUMMARIZE: 'AI_NOTHING_TO_SUMMARIZE',
  /** The provider declined to summarize this month (502, counted, #46). */
  AI_REFUSED: 'AI_REFUSED',
  /** Generic fallbacks for errors without a specific code (e.g. malformed JSON, unknown route). */
  BAD_REQUEST: 'BAD_REQUEST',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;
export type ApiErrorCode = (typeof ApiErrorCode)[keyof typeof ApiErrorCode];
export const apiErrorCodeSchema = z.nativeEnum(ApiErrorCode);
export const isApiErrorCode = (value: unknown): value is ApiErrorCode => apiErrorCodeSchema.safeParse(value).success;

/** Every non-2xx response body: `{ statusCode, message, error?, issues? }`. */
export const apiErrorSchema = z.object({
  statusCode: z.number().int(),
  message: z.string(),
  error: z.string().optional(),
  issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
