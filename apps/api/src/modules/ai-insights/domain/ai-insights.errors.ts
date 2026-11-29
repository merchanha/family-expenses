import { ApiErrorCode } from '@tandem/shared';
import { BadUpstreamOutputError, BusinessRuleError, LimitReachedError, UnavailableError } from '../../../common/domain-error';

/** Copy from decisions #46, #48 and #55; the web shows these messages as-is. */
export class AiLimitReachedError extends LimitReachedError {
  constructor(resetsAt: Date) {
    super('Daily Co-pilot limit reached. It resets at midnight.', ApiErrorCode.AI_LIMIT_REACHED, { resetsAt: resetsAt.toISOString() });
  }
}

export class AiUnavailableError extends UnavailableError {
  constructor() {
    super("Tandem Co-pilot isn't available right now.", ApiErrorCode.AI_UNAVAILABLE);
  }
}

export class AiInvalidSummaryError extends BadUpstreamOutputError {
  constructor() {
    super("Co-pilot couldn't produce a summary. Try again.", ApiErrorCode.AI_INVALID_OUTPUT);
  }
}

/** The provider refused to summarize (counted: the call was made, #46). */
export class AiSummaryRefusedError extends BadUpstreamOutputError {
  constructor() {
    super("Co-pilot couldn't produce a summary for this month.", ApiErrorCode.AI_REFUSED);
  }
}

/**
 * The AI context covers months that have started (household timezone). Checked before Financial
 * Progress runs, so the user sees AI wording rather than that module's (QA F2).
 */
export class AiFuturePeriodError extends BusinessRuleError {
  constructor(task: 'MONTHLY_SUMMARY' | 'QUESTION') {
    super(
      task === 'MONTHLY_SUMMARY'
        ? 'AI summaries are available for the current month and earlier.'
        : 'Tandem Co-pilot can answer questions about the current month and earlier.',
      ApiErrorCode.FUTURE_PERIOD,
    );
  }
}

export class NothingToSummarizeError extends BusinessRuleError {
  constructor() {
    super('Nothing to summarize yet', ApiErrorCode.AI_NOTHING_TO_SUMMARIZE);
  }
}

/**
 * The provider call failed (network, timeout, provider error, unusable finish). Internal: the use
 * case refunds the unit and answers 503. `reason` is a class name or finish reason — never content.
 */
export class AiProviderFailure extends Error {
  constructor(readonly reason: string) {
    super(`AI provider call failed: ${reason}`);
    this.name = 'AiProviderFailure';
  }
}
