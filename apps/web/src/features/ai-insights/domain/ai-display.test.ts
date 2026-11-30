import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api';
import { setTestLanguage } from '@/test/i18n';
import { networkErrorMessage } from '@/lib/form-errors';
import { aiMonthlySummary } from '@/test/fixtures';
import { toHistory } from '@/features/ai-insights/application/use-copilot-chat';
import {
  aiCapMessage,
  aiUnavailableMessage,
  aiErrorMessage,
  isCapReached,
  msUntilReset,
  resetTimeLabel,
  nudgeDismissKey,
  nudgeHighlight,
  questionsLeft,
} from '@/features/ai-insights/domain/ai-display';

describe('nudgeHighlight (PO #54)', () => {
  it('prefers the first BUDGET highlight', () => {
    expect(nudgeHighlight(aiMonthlySummary())?.text).toBe('Dining is at 92% of its budget.');
  });

  it('falls back to the first highlight, then to nothing', () => {
    expect(nudgeHighlight(aiMonthlySummary({ highlights: [{ kind: 'INCOME', text: 'Income held steady.' }] }))?.text).toBe('Income held steady.');
    expect(nudgeHighlight(aiMonthlySummary({ highlights: [] }))).toBeNull();
    expect(nudgeHighlight(null)).toBeNull();
  });
});

it('builds the per-user, per-month dismiss key', () => {
  expect(nudgeDismissKey('u1', { year: 2026, month: 3 })).toBe('tandem:ai-nudge-dismissed:u1:2026-03');
});

it('counts what is left of the daily allowance, never below zero', () => {
  const usage = { questionsUsed: 21, questionsLimit: 20, summariesUsed: 0, summariesLimit: 3, resetsAt: '2026-11-30T03:00:00.000Z' };
  expect(questionsLeft(usage)).toBe(0);
  expect(questionsLeft(null)).toBeNull();
});

describe('aiErrorMessage (PO #55)', () => {
  it('tells the household cap apart from the global throttler', () => {
    const cap = new ApiError(429, 'Daily Co-pilot limit reached.', { statusCode: 429, message: 'Daily Co-pilot limit reached.', error: 'AI_LIMIT_REACHED', resetsAt: '2026-11-30T03:00:00.000Z' }, 'AI_LIMIT_REACHED');
    const throttled = new ApiError(429, 'ThrottlerException: Too Many Requests', { statusCode: 429, message: 'ThrottlerException: Too Many Requests' });
    expect(isCapReached(cap)).toBe(true);
    expect(aiErrorMessage(cap)).toBe(aiCapMessage());
    expect(isCapReached(throttled)).toBe(false);
    expect(aiErrorMessage(throttled)).not.toBe(aiCapMessage());
  });

  it('branches on the error code, including a summary refusal (AI_REFUSED) vs invalid output', () => {
    const err = (status: number, error: string, message = 'server text') => new ApiError(status, message, { statusCode: status, message, error }, error);
    expect(aiErrorMessage(err(502, 'AI_REFUSED'))).toBe("Co-pilot couldn't produce a summary for this month.");
    expect(aiErrorMessage(err(502, 'AI_INVALID_OUTPUT'))).toBe("Co-pilot couldn't produce a summary. Try again.");
    expect(aiErrorMessage(err(503, 'AI_UNAVAILABLE'))).toBe(aiUnavailableMessage());
    expect(aiErrorMessage(err(422, 'AI_NOTHING_TO_SUMMARIZE'))).toBe('Nothing to summarize yet');
    expect(aiErrorMessage(err(429, 'TOO_MANY_REQUESTS'))).not.toBe(aiCapMessage());
  });

  it('maps provider failures, people-facing 4xx and network errors', () => {
    expect(aiErrorMessage(new ApiError(503, 'x'))).toBe(aiUnavailableMessage());
    expect(aiErrorMessage(new ApiError(502, 'x'))).toBe("Co-pilot couldn't produce a summary. Try again.");
    // Without a code, a 4xx gets the generic copy for its status; the API's own text is never shown (PO #63).
    expect(aiErrorMessage(new ApiError(422, 'Some server text'))).toBe("This operation can't be done.");
    expect(aiErrorMessage(new ApiError(422, 'x', { statusCode: 422, message: 'x', error: 'FUTURE_PERIOD' }, 'FUTURE_PERIOD'))).toBe(
      'Summaries are available for the current month and earlier.',
    );
    expect(aiErrorMessage(new ApiError(0, 'offline'))).toBe(networkErrorMessage());
    expect(aiErrorMessage(new ApiError(500, '{"stack":"..."}'))).toBe('Something went wrong on our side. Please try again.');
  });
});

describe('toHistory (PO #49)', () => {
  it('sends only the last 6 turns, each capped at 2000 chars', () => {
    const messages = Array.from({ length: 8 }, (_, i) => ({
      id: `m${i}`,
      role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
      content: i === 7 ? 'x'.repeat(2500) : `turn ${i}`,
      refused: i === 7 ? true : undefined,
    }));
    const history = toHistory(messages);
    expect(history).toHaveLength(6);
    expect(history[0]).toEqual({ role: 'user', content: 'turn 2' });
    expect(history[5]!.content).toHaveLength(2000);
    expect(Object.keys(history[5]!)).toEqual(['role', 'content']);
  });
});

describe('daily cap reset (PO #46)', () => {
  const usage = { questionsUsed: 20, questionsLimit: 20, summariesUsed: 0, summariesLimit: 3, resetsAt: '2026-11-30T03:00:00.000Z' };

  it('formats the reset time in the household timezone', async () => {
    expect(resetTimeLabel(usage.resetsAt, 'America/Argentina/Buenos_Aires')).toBe('Resets at 12:00 AM');
    // Spanish keeps the 24-hour clock (PO #64).
    await setTestLanguage('es');
    expect(resetTimeLabel(usage.resetsAt, 'America/Argentina/Buenos_Aires')).toBe('Se renueva a las 00:00');
  });

  it('re-checks status at the reset only while a cap is reached', () => {
    const now = new Date('2026-11-30T02:30:00.000Z').getTime();
    expect(msUntilReset(usage, now)).toBe(30 * 60 * 1000 + 1000);
    expect(msUntilReset({ ...usage, questionsUsed: 5 }, now)).toBe(false);
    expect(msUntilReset(usage, new Date('2026-11-30T04:00:00.000Z').getTime())).toBe(1000);
    expect(msUntilReset(null)).toBe(false);
  });

  it('adds the reset time to a cap error when the timezone is known', () => {
    const cap = new ApiError(429, 'x', { statusCode: 429, message: 'x', error: 'AI_LIMIT_REACHED', resetsAt: usage.resetsAt }, 'AI_LIMIT_REACHED');
    expect(aiErrorMessage(cap, 'America/Argentina/Buenos_Aires')).toBe('Daily Co-pilot limit reached. Resets at 12:00 AM.');
  });
});
