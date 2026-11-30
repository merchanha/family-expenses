import { ApiErrorCode } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { FixedClock } from '../../../common/testing/fakes';
import { allowanceFor, FixedLocales, InMemoryAiSummaryRepository, InMemoryAiUsageRepository, ScriptedTextGenerator, StubAssembler } from '../__tests__/fakes';
import { sampleContext } from '../__tests__/fixtures';
import { AiProviderFailure } from '../domain/ai-insights.errors';
import { QUESTION_INSTRUCTIONS, REFUSAL_ANSWER, SUMMARY_INSTRUCTIONS, UNVERIFIED_ANSWER } from '../domain/prompts';
import { AiSettings } from './ai-settings';
import { AskQuestionUseCase } from './ask-question.use-case';
import { GenerateMonthlySummaryUseCase } from './generate-monthly-summary.use-case';
import { GetAiStatusQuery } from './get-ai-status.query';
import { GetMonthlySummaryQuery } from './get-monthly-summary.query';

const A: HouseholdContext = { userId: 'u-a', householdId: 'h-a', partnerSlot: 'PARTNER_1', role: 'OWNER' };
const A2: HouseholdContext = { userId: 'u-a2', householdId: 'h-a', partnerSlot: 'PARTNER_2', role: 'MEMBER' };
const B: HouseholdContext = { userId: 'u-b', householdId: 'h-b', partnerSlot: 'PARTNER_1', role: 'OWNER' };
const DAY = '2026-11-29'; // 2026-11-29T15:00Z in Buenos Aires

const goodSummary = JSON.stringify({
  narrative: 'Income was $ 500.000,00 and expenses $ 182.345,50.',
  highlights: [{ kind: 'BUDGET', text: 'Restaurants used 120.00% of its budget.' }],
  suggestions: [{ kind: 'SPENDING_REDUCTION', title: 'Review Restaurants', rationale: 'Restaurants were $ 120.000,00; trimming 10% is one option. You decide.' }],
});

const errorCode = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code;
  }
  throw new Error('expected a rejection');
};

function setup(opts: { questions?: number; summaries?: number; available?: boolean; clock?: FixedClock } = {}) {
  const gen = new ScriptedTextGenerator(opts.available ?? true);
  const assembler = new StubAssembler();
  const { allowance, usage, clock } = allowanceFor(opts);
  const summaries = new InMemoryAiSummaryRepository();
  // A2 (Partner 2 of household A) reads English; everyone else the default ES.
  const locales = new FixedLocales().set('u-a2', 'EN');
  return {
    gen,
    locales,
    assembler,
    usage,
    summaries,
    clock,
    ask: new AskQuestionUseCase(gen, assembler, allowance, locales),
    summarize: new GenerateMonthlySummaryUseCase(gen, assembler, allowance, summaries, clock, locales),
    getSummary: new GetMonthlySummaryQuery(summaries, locales),
    status: (enabled = true) => new GetAiStatusQuery(new AiSettings(enabled, opts.questions ?? 20, opts.summaries ?? 3), gen, allowance),
    used: (kind: 'QUESTION' | 'SUMMARY', h = 'h-a') => usage.rows.get(`${h}|${DAY}|${kind}`) ?? 0,
  };
}

const q = (question: string, history: { role: 'user' | 'assistant'; content: string }[] = []) => ({ question, year: 2026, month: 11, history });

describe('AskQuestionUseCase (FOR-88, #49, #51)', () => {
  it('answers from the context and counts one unit; the request carries the data block and no tools', async () => {
    const s = setup();
    s.gen.reply('{"answer":"Expenses were $ 182.345,50.","offTopic":false}');
    await expect(s.ask.execute(A, q('How much did we spend?'))).resolves.toEqual({ answer: 'Expenses were $ 182.345,50.', refused: false });
    expect(s.used('QUESTION')).toBe(1);
    const req = s.gen.requests[0];
    expect(req.task).toBe('QUESTION');
    expect(req.data).toContain('"expenses":"$\u00a0182.345,50"');
    expect(req.turns.at(-1)).toEqual({ role: 'user', content: 'Question: How much did we spend?' });
    expect(Object.keys(req)).not.toContain('tools');
  });

  it('passes history (oldest first), dropping leading assistant turns', async () => {
    const s = setup();
    await s.ask.execute(A, q('And dining?', [{ role: 'assistant', content: 'Hi!' }, { role: 'user', content: 'Spend?' }, { role: 'assistant', content: 'A lot.' }]));
    expect(s.gen.requests[0].turns.map((t) => t.content)).toEqual(['Spend?', 'A lot.', 'Question: And dining?']);
  });

  it('refusal → friendly refused answer, still counted', async () => {
    const s = setup();
    s.gen.refuse();
    await expect(s.ask.execute(A, q('x'))).resolves.toEqual({ answer: REFUSAL_ANSWER.ES, refused: true });
    expect(s.used('QUESTION')).toBe(1);
  });

  it('off-topic → the model redirect with refused: true, counted', async () => {
    const s = setup();
    s.gen.reply('{"answer":"I can help with your household finances.","offTopic":true}');
    await expect(s.ask.execute(A, q('Weather?'))).resolves.toEqual({ answer: 'I can help with your household finances.', refused: true });
    expect(s.used('QUESTION')).toBe(1);
  });

  it('an amount not in the data is replaced (grounding check), counted', async () => {
    const s = setup();
    s.gen.reply('{"answer":"Cutting dining saves $ 12.000,00.","offTopic":false}');
    await expect(s.ask.execute(A, q('Save?'))).resolves.toEqual({ answer: UNVERIFIED_ANSWER.ES, refused: true });
    expect(s.used('QUESTION')).toBe(1);
  });

  it('provider failure → 503 AI_UNAVAILABLE and the unit is refunded', async () => {
    const s = setup();
    s.gen.next = new AiProviderFailure('APICallError');
    expect(await errorCode(s.ask.execute(A, q('x')))).toBe(ApiErrorCode.AI_UNAVAILABLE);
    expect(s.used('QUESTION')).toBe(0);
  });

  it('no usable provider → 503 before anything is counted or assembled', async () => {
    const s = setup({ available: false });
    expect(await errorCode(s.ask.execute(A, q('x')))).toBe(ApiErrorCode.AI_UNAVAILABLE);
    expect(s.used('QUESTION')).toBe(0);
    expect(s.assembler.calls).toBe(0);
    expect(s.gen.requests).toHaveLength(0);
  });

  it('cap per household (both partners share it), per day; 429 carries resetsAt = next local midnight', async () => {
    const s = setup({ questions: 2 });
    await s.ask.execute(A, q('1'));
    await s.ask.execute(A2, q('2'));
    let error: unknown;
    try {
      await s.ask.execute(A, q('3'));
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({ code: ApiErrorCode.AI_LIMIT_REACHED, details: { resetsAt: '2026-11-30T03:00:00.000Z' } });
    expect(s.gen.requests).toHaveLength(2);
    // Another household has its own allowance.
    await expect(s.ask.execute(B, q('1'))).resolves.toMatchObject({ refused: false });
    // After local midnight (03:00Z) the allowance resets.
    s.clock.advance(12 * 3600_000 + 1);
    await expect(s.ask.execute(A, q('4'))).resolves.toMatchObject({ refused: false });
  });

  it('day boundary uses the household timezone: 02:59Z is still yesterday in Buenos Aires', async () => {
    const usage = new InMemoryAiUsageRepository();
    const clock = new FixedClock(new Date('2026-11-30T02:59:00.000Z'));
    const { allowance } = allowanceFor({ usage, clock, questions: 1 });
    const gen = new ScriptedTextGenerator();
    const ask = new AskQuestionUseCase(gen, new StubAssembler(), allowance, new FixedLocales());
    await ask.execute(A, q('x'));
    expect(usage.rows.get(`h-a|2026-11-29|QUESTION`)).toBe(1);
    clock.advance(60_000); // 03:00Z = midnight local
    await ask.execute(A, q('y'));
    expect(usage.rows.get(`h-a|2026-11-30|QUESTION`)).toBe(1);
  });
});

describe('GenerateMonthlySummaryUseCase (FOR-87, FOR-89, #48)', () => {
  it('generates, stores and returns a grounded summary; one SUMMARY unit', async () => {
    const s = setup();
    s.gen.reply(goodSummary);
    const out = await s.summarize.execute(A, { year: 2026, month: 11 });
    expect(out).toMatchObject({ year: 2026, month: 11, generatedAt: '2026-11-29T15:00:00.000Z', highlights: [{ kind: 'BUDGET' }] });
    expect(out.suggestions[0]).toEqual({ kind: 'SPENDING_REDUCTION', title: 'Review Restaurants', rationale: expect.stringContaining('You decide') });
    expect(s.used('SUMMARY')).toBe(1);
    expect(s.gen.requests[0].task).toBe('MONTHLY_SUMMARY');
    await expect(s.getSummary.execute(A, { year: 2026, month: 11 })).resolves.toEqual({ summary: out });
    // Isolation: household B has no summary for the same month.
    await expect(s.getSummary.execute(B, { year: 2026, month: 11 })).resolves.toEqual({ summary: null });
  });

  it('a month with no transactions → 422, no call, nothing counted', async () => {
    const s = setup();
    s.assembler.context = sampleContext({ totals: { ...sampleContext().totals, transactionCount: 0 } });
    expect(await errorCode(s.summarize.execute(A, { year: 2026, month: 11 }))).toBe(ApiErrorCode.AI_NOTHING_TO_SUMMARIZE);
    expect(s.gen.requests).toHaveLength(0);
    expect(s.used('SUMMARY')).toBe(0);
  });

  it.each([
    ['invalid JSON', 'not json'],
    ['an invented amount', goodSummary.replace('$ 500.000,00', '$ 123.456,78')],
    ['a forbidden suggestion kind', goodSummary.replace('SPENDING_REDUCTION', 'AUTO_TRANSFER')],
  ])('%s → 502 AI_INVALID_OUTPUT, refunded, nothing stored', async (_, text) => {
    const s = setup();
    s.gen.reply(text);
    expect(await errorCode(s.summarize.execute(A, { year: 2026, month: 11 }))).toBe(ApiErrorCode.AI_INVALID_OUTPUT);
    expect(s.used('SUMMARY')).toBe(0);
    expect(s.summaries.rows.size).toBe(0);
  });

  it('provider failure → 503 and refund; refusal → 502 AI_REFUSED and counted', async () => {
    const s = setup();
    s.gen.next = new AiProviderFailure('TimeoutError');
    expect(await errorCode(s.summarize.execute(A, { year: 2026, month: 11 }))).toBe(ApiErrorCode.AI_UNAVAILABLE);
    expect(s.used('SUMMARY')).toBe(0);
    s.gen.refuse();
    expect(await errorCode(s.summarize.execute(A, { year: 2026, month: 11 }))).toBe(ApiErrorCode.AI_REFUSED);
    expect(s.used('SUMMARY')).toBe(1);
  });

  it('summary cap is separate from the question cap', async () => {
    const s = setup({ summaries: 1, questions: 1 });
    s.gen.reply(goodSummary);
    await s.summarize.execute(A, { year: 2026, month: 11 });
    expect(await errorCode(s.summarize.execute(A, { year: 2026, month: 11 }))).toBe(ApiErrorCode.AI_LIMIT_REACHED);
    s.gen.reply('{"answer":"ok","offTopic":false}');
    await expect(s.ask.execute(A, q('x'))).resolves.toMatchObject({ refused: false });
  });
});

describe('GetAiStatusQuery (FOR-93, #45)', () => {
  it('flag off → disabled, no usage', async () => {
    await expect(setup().status(false).execute(A)).resolves.toEqual({ enabled: false, available: false, usage: null });
  });

  it('flag on → availability + today’s household usage', async () => {
    const s = setup({ questions: 5, summaries: 2 });
    await s.ask.execute(A, q('x'));
    await expect(s.status().execute(A2)).resolves.toEqual({
      enabled: true,
      available: true,
      usage: { questionsUsed: 1, questionsLimit: 5, summariesUsed: 0, summariesLimit: 2, resetsAt: '2026-11-30T03:00:00.000Z' },
    });
    await expect(setup({ available: false }).status().execute(A)).resolves.toMatchObject({ enabled: true, available: false });
  });
});

describe('Co-pilot in the caller\'s language (P7, FOR-119, #61)', () => {
  it("questions use the asker's locale: instructions, data formats and replacement copy", async () => {
    const s = setup();
    s.gen.reply('{"answer":"Gastaron $ 182.345,50.","offTopic":false}');
    await s.ask.execute(A, q('¿Cuánto gastamos?'));
    expect(s.gen.requests[0].instructions).toBe(QUESTION_INSTRUCTIONS.ES);
    expect(s.gen.requests[0].data).toContain('"utilizationPercent":"120,00\u00a0%"');

    s.gen.reply('{"answer":"Expenses were ARS 182,345.50.","offTopic":false}');
    await expect(s.ask.execute(A2, q('How much?'))).resolves.toEqual({ answer: 'Expenses were ARS 182,345.50.', refused: false });
    expect(s.gen.requests[1].instructions).toBe(QUESTION_INSTRUCTIONS.EN);
    expect(s.gen.requests[1].data).toContain('"expenses":"ARS\u00a0182,345.50"');
    expect(s.gen.requests[1].data).toContain('"utilizationPercent":"120.00%"');

    s.gen.refuse();
    await expect(s.ask.execute(A2, q('x'))).resolves.toEqual({ answer: REFUSAL_ANSWER.EN, refused: true });
    s.gen.reply('{"answer":"That saves ARS 12,000.00.","offTopic":false}');
    await expect(s.ask.execute(A2, q('Save?'))).resolves.toEqual({ answer: UNVERIFIED_ANSWER.EN, refused: true });
  });

  it('grounding rejects invented amounts written in either format, and accepts real ones in both', async () => {
    const s = setup();
    for (const invented of ['$ 12.000,00', 'ARS 12,000.00', '$1.234', 'ARS 182.345']) {
      s.gen.reply(JSON.stringify({ answer: `Podrían ahorrar ${invented}.`, offTopic: false }));
      await expect(s.ask.execute(A, q('x'))).resolves.toEqual({ answer: UNVERIFIED_ANSWER.ES, refused: true });
    }
    for (const real of ['$ 182.345,50', 'ARS 182,345.50', '$ 500.000', '120.000,00 ARS']) {
      s.gen.reply(JSON.stringify({ answer: `Gastaron ${real}.`, offTopic: false }));
      await expect(s.ask.execute(A, q('x'))).resolves.toMatchObject({ refused: false });
    }
  });

  it('summaries are cached per household + month + locale; no cross-language fallback; one shared cap', async () => {
    const s = setup({ summaries: 2 });
    s.gen.reply(goodSummary);
    const es = await s.summarize.execute(A, { year: 2026, month: 11 });
    expect(s.gen.requests[0].instructions).toBe(SUMMARY_INSTRUCTIONS.ES);
    // The English-reading partner sees nothing yet: GET never falls back to another language.
    await expect(s.getSummary.execute(A2, { year: 2026, month: 11 })).resolves.toEqual({ summary: null });

    s.gen.reply(goodSummary.replace('Review Restaurants', 'Review dining'));
    const en = await s.summarize.execute(A2, { year: 2026, month: 11 });
    expect(s.gen.requests[1].instructions).toBe(SUMMARY_INSTRUCTIONS.EN);
    expect(s.used('SUMMARY')).toBe(2);
    await expect(s.getSummary.execute(A, { year: 2026, month: 11 })).resolves.toEqual({ summary: es });
    await expect(s.getSummary.execute(A2, { year: 2026, month: 11 })).resolves.toEqual({ summary: en });
    expect([...s.summaries.rows.keys()].sort()).toEqual(['h-a|2026|11|EN', 'h-a|2026|11|ES']);
    // Both languages draw on the same household allowance.
    expect(await errorCode(s.summarize.execute(A, { year: 2026, month: 11 }))).toBe(ApiErrorCode.AI_LIMIT_REACHED);
  });
});
