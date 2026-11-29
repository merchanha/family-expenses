import { createAnthropic, type AnthropicLanguageModelOptions } from '@ai-sdk/anthropic';
import type { LanguageModel, SystemModelMessage } from 'ai';
import type { Env } from '../../../config/env';
import type { AiTextRequest } from '../domain/ai-text-generator';
import { createFakeLanguageModel } from './fake-language-model';

export type ProviderOptions = NonNullable<SystemModelMessage['providerOptions']>;

/**
 * The configured language model plus its provider-specific knobs. This file is the only place that
 * knows which provider is in use: switching provider = a new branch here + env (user decision).
 */
export interface AiModelSetup {
  /** A model object, never a bare string id (a string would route through the Vercel gateway). */
  model: Exclude<LanguageModel, string>;
  modelId: string;
  /** Per-call provider options (effort, refusal fallback). */
  callOptions(effort: AiTextRequest['effort']): ProviderOptions | undefined;
  /** Prompt-cache breakpoint for the frozen prefix. */
  cacheOptions: ProviderOptions | undefined;
}

/** Nest DI token for `AiModelSetup | null` (null = no usable provider → 503, #45). */
export const AI_MODEL_SETUP = Symbol('AI_MODEL_SETUP');

type AiEnv = Pick<Env, 'AI_INSIGHTS_ENABLED' | 'AI_PROVIDER' | 'AI_MODEL' | 'ANTHROPIC_API_KEY'>;

export function createAiModelSetup(env: AiEnv): AiModelSetup | null {
  if (!env.AI_INSIGHTS_ENABLED) return null;
  if (env.AI_PROVIDER === 'fake') {
    return { model: createFakeLanguageModel(), modelId: 'fake', callOptions: () => undefined, cacheOptions: undefined };
  }
  if (!env.ANTHROPIC_API_KEY) return null;
  const anthropic = createAnthropic({ apiKey: env.ANTHROPIC_API_KEY });
  return {
    model: anthropic(env.AI_MODEL),
    modelId: env.AI_MODEL,
    callOptions: (effort) => ({
      anthropic: {
        // Opus 5.5 always thinks; effort is the depth/cost lever (default there is medium).
        effort,
        // A classifier decline is retried server-side on Anthropic's recommended fallback model.
        fallbacks: 'default',
      } satisfies AnthropicLanguageModelOptions,
    }),
    cacheOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } satisfies AnthropicLanguageModelOptions },
  };
}
