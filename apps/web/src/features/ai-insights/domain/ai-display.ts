import { ApiErrorCode, aiLimitErrorSchema, type AiHighlightKind, type AiMonthlySummary, type AiSuggestionKind, type AiUsage } from '@tandem/shared';
import { ApiError } from '@/lib/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/form-errors';
import { currentLocaleTag, i18n } from '@/lib/i18n';
import { toMonthParam, type YearMonth } from '@/lib/month';

// Copy in the active language (PO #51/#55, P7). Functions, not constants, so a language switch applies.

/** PO #51: shown on the page and under the chat. */
export function aiDisclaimer(): string {
  return i18n.t('ai:disclaimer');
}

export function aiUnavailableMessage(): string {
  return i18n.t('ai:unavailable');
}

export function aiCapMessage(): string {
  return i18n.t('ai:capMessage');
}

/** PO #53 starter chips, asked in the active language. */
export function starterQuestions(): string[] {
  return [i18n.t('ai:starters.food'), i18n.t('ai:starters.increase'), i18n.t('ai:starters.save')];
}

export function highlightLabel(kind: AiHighlightKind): string {
  return i18n.t(`ai:highlights.${kind}`);
}

interface SuggestionDisplay {
  label: string;
  /** Plain navigation only (PO #50): the person makes any change themselves. */
  link: { to: string; label: string };
}

const SUGGESTION_LINKS: Record<AiSuggestionKind, { to: string; key: 'linkTransactions' | 'linkBudgets' | 'linkGoals' }> = {
  SPENDING_REDUCTION: { to: '/transactions', key: 'linkTransactions' },
  BUDGET_ADJUSTMENT: { to: '/categories', key: 'linkBudgets' },
  SAVINGS_GOAL: { to: '/goals', key: 'linkGoals' },
};

export function suggestionDisplay(kind: AiSuggestionKind): SuggestionDisplay {
  const link = SUGGESTION_LINKS[kind];
  return { label: i18n.t(`ai:suggestions.${kind}`), link: { to: link.to, label: i18n.t(`ai:suggestions.${link.key}`) } };
}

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

/** "Se renueva a las 00:00" / "Resets at 12:00 AM" in the household timezone (PO answer on #46); the clock follows the language (#64). */
export function resetTimeLabel(resetsAt: string, timeZone: string): string {
  const locale = currentLocaleTag();
  // Argentina reads a 24-hour clock ("00:00"); en-US uses AM/PM ("12:00 AM"). Plain spaces so the copy reads the same everywhere.
  const time = new Intl.DateTimeFormat(locale, { timeZone, hour: '2-digit', minute: '2-digit', ...(locale.startsWith('es') ? { hourCycle: 'h23' as const } : {}) })
    .format(new Date(resetsAt))
    .replace(/[\u202f\u00a0]/g, ' ');
  return i18n.t('ai:resetsAt', { time });
}

/** "Daily Co-pilot limit reached. Resets at 00:00." — the reset said once; the generic wording when the time is unknown. */
export function capMessage(resetsAt: string | null | undefined, timeZone: string): string {
  return resetsAt ? `${i18n.t('ai:capReached')} ${resetTimeLabel(resetsAt, timeZone)}.` : aiCapMessage();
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
 * Human copy for a failed AI call (PO #55), in the active language. Branches on the body's `error`
 * code (ApiError.code), falling back on the status; never shows raw JSON or the API's own message (PO #63).
 */
export function aiErrorMessage(error: unknown, timeZone?: string): string {
  if (!(error instanceof ApiError)) return apiErrorMessage(error);
  if (error.status === 0) return networkErrorMessage();
  switch (error.code) {
    case ApiErrorCode.AI_LIMIT_REACHED: {
      const cap = aiLimitErrorSchema.safeParse(error.body);
      return cap.success && timeZone ? capMessage(cap.data.resetsAt, timeZone) : aiCapMessage();
    }
    case ApiErrorCode.AI_UNAVAILABLE:
      return aiUnavailableMessage();
    case ApiErrorCode.AI_INVALID_OUTPUT:
      return i18n.t('ai:summaryFailed');
    case ApiErrorCode.AI_REFUSED:
      return i18n.t('ai:summaryRefused');
    case ApiErrorCode.AI_NOTHING_TO_SUMMARIZE:
      return i18n.t('ai:nothingToSummarize');
    // FUTURE_PERIOD is shared with /progress; on AI screens it means "current month and earlier" (BE note).
    case ApiErrorCode.FUTURE_PERIOD:
      return i18n.t('ai:page.futureMonth');
  }
  if (error.code === 'INVALID_RESPONSE') return apiErrorMessage(error);
  if (error.status === 429) return i18n.t('ai:throttled');
  if (error.status === 503) return aiUnavailableMessage();
  if (error.status === 502) return i18n.t('ai:summaryFailed');
  // Other codes (FUTURE_PERIOD, validation…) are translated by code, else by status.
  return apiErrorMessage(error);
}
