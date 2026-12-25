import { ConfigService } from '@nestjs/config';
import { APICallError } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { validateEnv, type Env } from '../../../config/env';
import { AiProviderFailure } from '../domain/ai-insights.errors';
import type { AiTextRequest } from '../domain/ai-text-generator';
import { createAiModelSetup, type AiModelSetup } from './ai-model';
import { AiSdkTextGenerator } from './ai-sdk-text-generator';

type GenerateResult = Awaited<ReturnType<MockLanguageModelV4['doGenerate']>>;
const BASE_ENV = { DATABASE_URL: 'postgresql://x:y@localhost:5433/db', JWT_ACCESS_SECRET: 'a'.repeat(32) };
const config = (over: Record<string, string> = {}) => new ConfigService<Env, true>(validateEnv({ ...BASE_ENV, ...over }));

const result = (unified: GenerateResult['finishReason']['unified'], text = '{"answer":"ok"}', raw = 'end_turn'): GenerateResult => ({
  content: text ? [{ type: 'text', text }] : [],
  finishReason: { unified, raw },
  usage: { inputTokens: { total: 120, noCache: 20, cacheRead: 100, cacheWrite: 0 }, outputTokens: { total: 30, text: 30, reasoning: 0 } },
  warnings: [],
});

const request: AiTextRequest = {
  task: 'QUESTION',
  system: 'SYSTEM',
  instructions: 'INSTRUCTIONS',
  data: '<household_data>{}</household_data>',
  turns: [
    { role: 'user', content: 'Earlier?' },
    { role: 'assistant', content: 'Earlier answer.' },
    { role: 'user', content: 'Question: now?' },
  ],
  effort: 'low',
};

function generatorWith(doGenerate: MockLanguageModelV4['doGenerate'] | GenerateResult, setupOver: Partial<AiModelSetup> = {}) {
  const model = new MockLanguageModelV4({ doGenerate });
  const setup: AiModelSetup = {
    model,
    modelId: 'claude-opus-5-5',
    callOptions: (effort) => ({ anthropic: { effort, fallbacks: 'default' } }),
    cacheOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } },
    ...setupOver,
  };
  return { model, generator: new AiSdkTextGenerator(setup, config({ AI_MAX_OUTPUT_TOKENS: '777', AI_TIMEOUT_MS: '5000' })) };
}

describe('AiSdkTextGenerator (Vercel AI SDK adapter, mocked model)', () => {
  it('sends system prompt, cached instructions, data block, then turns; caps output; never sends tools', async () => {
    const { model, generator } = generatorWith(result('stop'));
    const out = await generator.generate(request);
    expect(out).toEqual({ outcome: 'completed', text: '{"answer":"ok"}', stats: { model: 'claude-opus-5-5', inputTokens: 120, outputTokens: 30 } });
    const call = model.doGenerateCalls[0];
    expect(call.prompt.map((m) => m.role)).toEqual(['system', 'system', 'user', 'user', 'assistant', 'user']);
    expect(call.prompt[0]).toMatchObject({ role: 'system', content: 'SYSTEM' });
    expect(call.prompt[1]).toMatchObject({ role: 'system', content: 'INSTRUCTIONS', providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } } });
    expect(JSON.stringify(call.prompt[2])).toContain('<household_data>');
    expect(call.maxOutputTokens).toBe(777);
    expect(call.providerOptions).toEqual({ anthropic: { effort: 'low', fallbacks: 'default' } });
    expect(call.tools ?? []).toHaveLength(0);
  });

  it.each([
    ['length', 'truncated'],
    ['content-filter', 'refused'],
  ] as const)('finishReason %s → %s', async (finish, outcome) => {
    const { generator } = generatorWith(result(finish, finish === 'content-filter' ? '' : 'partial', 'refusal'));
    await expect(generator.generate(request)).resolves.toMatchObject({ outcome });
  });

  it.each(['error', 'other', 'interrupted'] as const)('finishReason %s → AiProviderFailure', async (finish) => {
    const { generator } = generatorWith(result(finish));
    await expect(generator.generate(request)).rejects.toEqual(new AiProviderFailure(`finish_${finish}`));
  });

  it('provider errors surface as AiProviderFailure with the class name only (no message content)', async () => {
    const secret = 'leaked prompt text and sk-ant-key';
    const { generator } = generatorWith(async () => {
      throw new APICallError({ message: secret, url: 'https://api.anthropic.com', requestBodyValues: {}, statusCode: 400, isRetryable: false });
    });
    const error = await generator.generate(request).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiProviderFailure);
    expect((error as AiProviderFailure).reason).toBe('APICallError');
    expect(String((error as Error).message)).not.toContain(secret);
  });

  it('retryable errors are retried by the SDK within the total timeout, then reported as one failure', async () => {
    let calls = 0;
    const { generator } = generatorWith(async () => {
      calls += 1;
      throw new APICallError({ message: 'overloaded', url: 'x', requestBodyValues: {}, statusCode: 529, isRetryable: true });
    });
    await expect(generator.generate(request)).rejects.toBeInstanceOf(AiProviderFailure);
    // maxRetries 2 with the SDK's real backoff (~2 s, then ~4 s); AI_TIMEOUT_MS=5000 caps the total,
    // so the third attempt may not happen. Either way the caller gets one failure, within the cap.
    expect(calls).toBeGreaterThanOrEqual(2);
    expect(calls).toBeLessThanOrEqual(3);
  }, 15_000);

  it('without a model setup it is unavailable and refuses to call', async () => {
    const generator = new AiSdkTextGenerator(null, config());
    expect(generator.available).toBe(false);
    await expect(generator.generate(request)).rejects.toEqual(new AiProviderFailure('NotConfigured'));
  });
});

describe('AI model setup and env (FOR-93, #45)', () => {
  const env = (over: Record<string, string> = {}) => validateEnv({ ...BASE_ENV, ...over });

  it('flag is off by default and on only for exactly "true"', () => {
    expect(env().AI_INSIGHTS_ENABLED).toBe(false);
    expect(env({ AI_INSIGHTS_ENABLED: 'TRUE' }).AI_INSIGHTS_ENABLED).toBe(false);
    expect(env({ AI_INSIGHTS_ENABLED: '1' }).AI_INSIGHTS_ENABLED).toBe(false);
    expect(env({ AI_INSIGHTS_ENABLED: 'true' }).AI_INSIGHTS_ENABLED).toBe(true);
  });

  it('defaults: fake outside production, anthropic in production; fake rejected in production; caps', () => {
    expect(env()).toMatchObject({
      AI_PROVIDER: 'fake',
      AI_MODEL: 'claude-opus-5-5',
      AI_DAILY_QUESTION_LIMIT: 20,
      AI_DAILY_SUMMARY_LIMIT: 3,
      AI_MAX_OUTPUT_TOKENS: 2048,
      AI_TIMEOUT_MS: 30000,
    });
    // Every other production requirement satisfied (FOR-104), so only AI_PROVIDER is under test.
    const prod = {
      NODE_ENV: 'production',
      REFRESH_COOKIE_SECURE: 'true',
      REFRESH_COOKIE_SAMESITE: 'lax',
      WEB_APP_URL: 'https://app.example.com',
      CORS_ORIGIN: 'https://app.example.com',
      MAIL_RELAY_URL: 'https://relay.example.com/exec',
      MAIL_RELAY_TOKEN: 'relay-token-placeholder-0123456789abcdef',
      PROXY_SHARED_SECRET: 'proxy-secret-placeholder-0123456789abcdef',
    };
    expect(env(prod).AI_PROVIDER).toBe('anthropic');
    expect(() => env({ ...prod, AI_PROVIDER: 'fake' })).toThrow(/AI_PROVIDER=fake is not allowed in production/);
  });

  it('boots without a key: flag off → no model; anthropic without key → no model (503); with key → anthropic model', () => {
    expect(createAiModelSetup(env())).toBeNull();
    expect(createAiModelSetup(env({ AI_INSIGHTS_ENABLED: 'true', AI_PROVIDER: 'anthropic' }))).toBeNull();
    const fake = createAiModelSetup(env({ AI_INSIGHTS_ENABLED: 'true' }));
    expect(fake?.modelId).toBe('fake');
    expect(fake?.callOptions('low')).toBeUndefined();
    const real = createAiModelSetup(env({ AI_INSIGHTS_ENABLED: 'true', AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'sk-ant-test-not-real' }));
    expect(real?.modelId).toBe('claude-opus-5-5');
    expect(real?.model).toMatchObject({ modelId: 'claude-opus-5-5' });
    expect(real?.callOptions('medium')).toEqual({ anthropic: { effort: 'medium', fallbacks: 'default' } });
    expect(real?.cacheOptions).toEqual({ anthropic: { cacheControl: { type: 'ephemeral' } } });
  });
});
