import { ApiErrorCode, aiLimitErrorSchema, type AiHighlightKind, type AiMonthlySummary, type AiSuggestionKind, type AiUsage } from '@tandem/shared';
import { ApiError } from '@/lib/api';
import { NETWORK_ERROR_MESSAGE } from '@/lib/form-errors';
import { toMonthParam, type YearMonth } from '@/lib/month';

/** PO #51: shown on the page and under the chat. */
export const AI_DISCLAIMER =
  "Tandem Co-pilot suggests based on your recorded data. It isn't financial advice and never changes anything — you decide.";

/** PO #55 copy. */
export const AI_UNAVAILABLE_MESSAGE = "Tandem Co-pilot isn't available right now.";
export const AI_CAP_MESSAGE = 'Daily Co-pilot limit reached. It resets at midnight.';
const AI_CAP_REACHED = 'Daily Co-pilot limit reached.';
const SUMMARY_FAILED_MESSAGE = "Co-pilot couldn't produce a summary. Try again.";
const SUMMARY_REFUSED_MESSAGE = "Co-pilot couldn't produce a summary for this month.";
const THROTTLED_MESSAGE = "You're going a bit fast. Wait a moment and try again.";

/** PO #53 starter chips. */
export const STARTER_QUESTIONS = [
  'How much did we spend on food this month?',
  'Which category increased the most?',
  'What are our biggest opportunities to save money?',
] as const;

export const HIGHLIGHT_LABELS: Record<AiHighlightKind, string> = {
  SPENDING: 'Spending',
  BUDGET: 'Budget',
  SAVINGS: 'Savings',
  INCOME: 'Income',
};

interface SuggestionDisplay {
  label: string;
  /** Plain navigation only (PO #50): the person makes any change themselves. */
  link: { to: string; label: string };
}

export const SUGGESTION_DISPLAY: Record<AiSuggestionKind, SuggestionDisplay> = {
  SPENDING_REDUCTION: { label: 'Spending', link: { to: '/transactions', label: 'View transactions' } },
  BUDGET_ADJUSTMENT: { label: 'Budget', link: { to: '/categories', label: 'View budgets' } },
  SAVINGS_GOAL: { label: 'Savings goal', link: { to: '/goals', label: 'View goals' } },
};

/** Remaining allowance; counts are integers, not money. */
export function remaining(used: number, limit: number): number {
  return Math.max(0, limit - used);
}

export function questionsLeft(usage: AiUsage | null | undefined): number | null {
  return usage ? remaining(usage.questionsUsed, usage.questionsLimit) : null;
}

export function summariesLeft(usage: AiUsage | null | undefined): number | null {
  return usage ? remaining(usage.summariesUsed, usage.summariesLimit) : null;
}

/** PO #54: the first BUDGET highlight, else the first highlight, else nothing. */
export function nudgeHighlight(summary: AiMonthlySummary | null | undefined): AiMonthlySummary['highlights'][number] | null {
  if (!summary) return null;
  return summary.highlights.find((h) => h.kind === 'BUDGET') ?? summary.highlights[0] ?? null;
}

/** PO #54: per user, per month. */
export function nudgeDismissKey(userId: string, month: YearMonth): string {
  return `tandem:ai-nudge-dismissed:${userId}:${toMonthParam(month)}`;
}

/** The household's daily cap (429 with `resetsAt`), as opposed to the global throttler's 429. */
export function isCapReached(error: unknown): boolean {
  return error instanceof ApiError && error.status === 429 && error.code === ApiErrorCode.AI_LIMIT_REACHED;
}

/** "Resets at 00:00" in the household timezone (PO answer on #46). */
export function resetTimeLabel(resetsAt: string, timeZone: string): string {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(resetsAt));
  return `Resets at ${time}`;
}

/** "Daily Co-pilot limit reached. Resets at 00:00." — the reset said once; the API's wording when the time is unknown. */
export function capMessage(resetsAt: string | null | undefined, timeZone: string): string {
  return resetsAt ? `${AI_CAP_REACHED} ${resetTimeLabel(resetsAt, timeZone)}.` : AI_CAP_MESSAGE;
}

/** Until when a capped status should wait before checking again (ms), or false when not capped. */
export function msUntilReset(usage: AiUsage | null | undefined, now: number = Date.now()): number | false {
  if (!usage) return false;
  const capped = usage.questionsUsed >= usage.questionsLimit || usage.summariesUsed >= usage.summariesLimit;
  if (!capped) return false;
  // At least 1 s (clock skew), at most 1 h (re-check periodically anyway).
  return Math.min(Math.max(new Date(usage.resetsAt).getTime() - now + 1000, 1000), 60 * 60 * 1000);
}

/**
 * Human copy for a failed AI call (PO #55). Branches on the body's `error` code (ApiError.code),
 * falling back on the status; never shows raw JSON.
 */
export function aiErrorMessage(error: unknown, timeZone?: string): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.status === 0) return NETWORK_ERROR_MESSAGE;
  switch (error.code) {
    case 'INVALID_RESPONSE':
      return 'We got an unexpected response from Tandem. Please try again.';
    case ApiErrorCode.AI_LIMIT_REACHED: {
      const cap = aiLimitErrorSchema.safeParse(error.body);
      return cap.success && timeZone ? capMessage(cap.data.resetsAt, timeZone) : AI_CAP_MESSAGE;
    }
    case ApiErrorCode.AI_UNAVAILABLE:
      return AI_UNAVAILABLE_MESSAGE;
    case ApiErrorCode.AI_INVALID_OUTPUT:
      return SUMMARY_FAILED_MESSAGE;
    case ApiErrorCode.AI_REFUSED:
      return SUMMARY_REFUSED_MESSAGE;
    case ApiErrorCode.AI_NOTHING_TO_SUMMARIZE:
      return 'Nothing to summarize yet';
  }
  if (error.status === 429) return THROTTLED_MESSAGE;
  if (error.status === 503) return AI_UNAVAILABLE_MESSAGE;
  if (error.status === 502) return SUMMARY_FAILED_MESSAGE;
  // Other 422s (future month) and 400 messages are written for people.
  if (error.status === 422 || error.status === 400) return error.message;
  return 'Something went wrong on our side. Please try again.';
}
