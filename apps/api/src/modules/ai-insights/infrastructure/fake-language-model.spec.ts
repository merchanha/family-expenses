import { ConfigService } from '@nestjs/config';
import { aiSummaryContentSchema, type Locale } from '@tandem/shared';
import { validateEnv, type Env } from '../../../config/env';
import { sampleContext } from '../__tests__/fixtures';
import { moneyFiguresOf } from '../domain/finance-context';
import { ungroundedAmounts } from '../domain/grounding';
import { localizeFigures } from '../domain/locale-format';
import { parseQuestionOutput, QUESTION_INSTRUCTIONS, renderDataBlock, SUMMARY_INSTRUCTIONS, SYSTEM_PROMPT, summaryText } from '../domain/prompts';
import type { AiTextRequest } from '../domain/ai-text-generator';
import { AiSdkTextGenerator } from './ai-sdk-text-generator';
import { createFakeLanguageModel, FAKE_HTML, INVENTED_AMOUNT, type FakeMode } from './fake-language-model';

const config = new ConfigService<Env, true>(validateEnv({ DATABASE_URL: 'postgresql://x:y@localhost:5433/db', JWT_ACCESS_SECRET: 'a'.repeat(32) }));
const generator = (mode: FakeMode = 'ok') =>
  new AiSdkTextGenerator({ model: createFakeLanguageModel(mode), modelId: 'fake', callOptions: () => undefined, cacheOptions: undefined }, config);

const ctx = sampleContext();
const ask = (question: string, locale: Locale = 'ES'): AiTextRequest => ({
  task: 'QUESTION',
  system: SYSTEM_PROMPT,
  instructions: QUESTION_INSTRUCTIONS[locale],
  data: renderDataBlock(localizeFigures(ctx, locale)),
  turns: [{ role: 'user', content: `Question: ${question}` }],
  effort: 'low',
});
const summarize = (locale: Locale = 'ES'): AiTextRequest => ({
  ...ask('', locale),
  task: 'MONTHLY_SUMMARY',
  instructions: SUMMARY_INSTRUCTIONS[locale],
  turns: [{ role: 'user', content: 'Write the monthly summary for 2026-11.' }],
});
const textOf = async (g: AiSdkTextGenerator, r: AiTextRequest) => {
  const out = await g.generate(r);
  if (out.outcome === 'refused') throw new Error('refused');
  return out.text;
};
/** es-AR uses non-breaking spaces; compare on normal spaces. */
const plain = (s: string) => s.replace(/\u00a0/g, ' ');

describe('fake language model (#52, P7 locales)', () => {
  it('ES summary: Spanish copy, es-AR figures copied from the data, grounded (FOR-114: "120,00 %")', async () => {
    const content = aiSummaryContentSchema.parse(JSON.parse(await textOf(generator(), summarize('ES'))));
    const text = plain(summaryText(content));
    expect(text).toContain('Colchón de flujo neto de $ 317.654,50');
    expect(text).toContain('Restaurants usó el 120,00 % de su presupuesto.');
    expect(text).toContain('Ustedes deciden.');
    expect(text).not.toMatch(/\d\.\d{2}%/);
    expect(content.suggestions[0].kind).toBe('SPENDING_REDUCTION');
    expect(ungroundedAmounts(summaryText(content), moneyFiguresOf(ctx))).toEqual([]);
  });

  it('EN summary: English copy, en-US figures, grounded', async () => {
    const content = aiSummaryContentSchema.parse(JSON.parse(await textOf(generator(), summarize('EN'))));
    const text = plain(summaryText(content));
    expect(text).toContain('a Net Cash Flow Buffer of ARS 317,654.50');
    expect(text).toContain('Restaurants used 120.00% of its budget.');
    expect(text).toContain('You decide.');
    expect(ungroundedAmounts(summaryText(content), moneyFiguresOf(ctx))).toEqual([]);
  });

  it('answers follow the locale and are grounded', async () => {
    const es = parseQuestionOutput(await textOf(generator(), ask('¿Cuánto?', 'ES')))!.answer;
    expect(plain(es)).toContain('sus gastos fueron $ 182.345,50');
    expect(ungroundedAmounts(es, moneyFiguresOf(ctx))).toEqual([]);
    const en = parseQuestionOutput(await textOf(generator(), ask('How much?', 'EN')))!.answer;
    expect(plain(en)).toContain('your expenses were ARS 182,345.50');
    expect(ungroundedAmounts(en, moneyFiguresOf(ctx))).toEqual([]);
  });

  it.each(['ES', 'EN'] as const)('triggers in the question override the default mode (%s)', async (locale) => {
    await expect(generator().generate(ask('[[refuse]]', locale))).resolves.toMatchObject({ outcome: 'refused' });
    await expect(generator().generate(ask('[[error]]', locale))).rejects.toMatchObject({ reason: 'FakeProviderError' });
    const invented = parseQuestionOutput(await textOf(generator(), ask('[[invent]]', locale)))!.answer;
    expect(invented).toContain(INVENTED_AMOUNT[locale]);
    expect(ungroundedAmounts(invented, moneyFiguresOf(ctx))).toEqual(['987654.32']);
    expect(parseQuestionOutput(await textOf(generator(), ask('[[html]]', locale)))!.answer).toContain(FAKE_HTML);
  });

  it('a default mode (tests only) exercises summary failures, which have no question to carry a trigger', async () => {
    await expect(generator('refusal').generate(summarize())).resolves.toMatchObject({ outcome: 'refused' });
    await expect(generator('error').generate(summarize())).rejects.toMatchObject({ reason: 'FakeProviderError' });
    expect(await textOf(generator('invalid'), summarize())).not.toContain('{');
    const invented = await textOf(generator('invent'), summarize('EN'));
    expect(ungroundedAmounts(summaryText(aiSummaryContentSchema.parse(JSON.parse(invented))), moneyFiguresOf(ctx))).toEqual(['987654.32']);
  });
});
