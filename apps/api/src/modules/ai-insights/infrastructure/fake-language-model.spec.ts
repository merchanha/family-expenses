import { ConfigService } from '@nestjs/config';
import { aiSummaryContentSchema } from '@tandem/shared';
import { validateEnv, type Env } from '../../../config/env';
import { sampleContext } from '../__tests__/fixtures';
import { moneyFiguresOf } from '../domain/finance-context';
import { ungroundedAmounts } from '../domain/grounding';
import { parseQuestionOutput, QUESTION_INSTRUCTIONS, renderDataBlock, SUMMARY_INSTRUCTIONS, SYSTEM_PROMPT, summaryText } from '../domain/prompts';
import type { AiTextRequest } from '../domain/ai-text-generator';
import { AiSdkTextGenerator } from './ai-sdk-text-generator';
import { createFakeLanguageModel, FAKE_HTML, formatArs, type FakeMode } from './fake-language-model';

const config = new ConfigService<Env, true>(validateEnv({ DATABASE_URL: 'postgresql://x:y@localhost:5433/db', JWT_ACCESS_SECRET: 'a'.repeat(32) }));
const generator = (mode: FakeMode = 'ok') =>
  new AiSdkTextGenerator({ model: createFakeLanguageModel(mode), modelId: 'fake', callOptions: () => undefined, cacheOptions: undefined }, config);

const ctx = sampleContext();
const ask = (question: string): AiTextRequest => ({
  task: 'QUESTION',
  system: SYSTEM_PROMPT,
  instructions: QUESTION_INSTRUCTIONS,
  data: renderDataBlock(ctx),
  turns: [{ role: 'user', content: `Question: ${question}` }],
  effort: 'low',
});
const summarize: AiTextRequest = { ...ask(''), task: 'MONTHLY_SUMMARY', instructions: SUMMARY_INSTRUCTIONS, turns: [{ role: 'user', content: 'Write the monthly summary for 2026-11.' }] };
const textOf = async (g: AiSdkTextGenerator, r: AiTextRequest) => {
  const out = await g.generate(r);
  if (out.outcome === 'refused') throw new Error('refused');
  return out.text;
};

describe('fake language model (#52)', () => {
  it('formats money es-AR without arithmetic', () => {
    expect(formatArs('1234567.50')).toBe('$ 1.234.567,50');
    expect(formatArs('-20000.00')).toBe('-$ 20.000,00');
    expect(formatArs('0.00')).toBe('$ 0,00');
  });

  it('summary: valid contract, only context figures', async () => {
    const content = aiSummaryContentSchema.parse(JSON.parse(await textOf(generator(), summarize)));
    expect(content.narrative).toContain('$ 500.000,00');
    expect(content.suggestions[0].kind).toBe('SPENDING_REDUCTION');
    expect(ungroundedAmounts(summaryText(content), moneyFiguresOf(ctx))).toEqual([]);
  });

  it('answer: echoes context figures and is grounded', async () => {
    const answer = parseQuestionOutput(await textOf(generator(), ask('How much?')))!.answer;
    expect(answer).toContain('$ 182.345,50');
    expect(ungroundedAmounts(answer, moneyFiguresOf(ctx))).toEqual([]);
  });

  it('triggers in the question override the default mode', async () => {
    await expect(generator().generate(ask('[[refuse]]'))).resolves.toMatchObject({ outcome: 'refused' });
    await expect(generator().generate(ask('[[error]]'))).rejects.toMatchObject({ reason: 'FakeProviderError' });
    const invented = parseQuestionOutput(await textOf(generator(), ask('[[invent]]')))!.answer;
    expect(ungroundedAmounts(invented, moneyFiguresOf(ctx))).not.toEqual([]);
    expect(parseQuestionOutput(await textOf(generator(), ask('[[html]]')))!.answer).toContain(FAKE_HTML);
  });

  it('a default mode (tests only) exercises summary failures, which have no question to carry a trigger', async () => {
    await expect(generator('refusal').generate(summarize)).resolves.toMatchObject({ outcome: 'refused' });
    await expect(generator('error').generate(summarize)).rejects.toMatchObject({ reason: 'FakeProviderError' });
    expect(await textOf(generator('invalid'), summarize)).not.toContain('{');
  });
});
