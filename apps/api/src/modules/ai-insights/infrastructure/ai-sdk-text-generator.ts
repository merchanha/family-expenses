import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateText, type ModelMessage } from 'ai';
import type { Env } from '../../../config/env';
import { AiProviderFailure } from '../domain/ai-insights.errors';
import { AiTextGenerator, type AiTextRequest, type AiTextResult } from '../domain/ai-text-generator';
import { AI_MODEL_SETUP, type AiModelSetup } from './ai-model';

/**
 * AiTextGenerator on the Vercel AI SDK (`generateText`, provider-neutral). Never sends `tools`, so
 * the model has no way to act (#51). Message order keeps the cacheable prefix first: system prompt,
 * frozen task instructions (cache breakpoint), then the per-request data block and turns.
 */
@Injectable()
export class AiSdkTextGenerator extends AiTextGenerator {
  private readonly maxOutputTokens: number;
  private readonly timeoutMs: number;

  constructor(
    @Inject(AI_MODEL_SETUP) private readonly setup: AiModelSetup | null,
    config: ConfigService<Env, true>,
  ) {
    super();
    this.maxOutputTokens = config.get('AI_MAX_OUTPUT_TOKENS', { infer: true });
    this.timeoutMs = config.get('AI_TIMEOUT_MS', { infer: true });
  }

  get available(): boolean {
    return this.setup !== null;
  }

  async generate(request: AiTextRequest): Promise<AiTextResult> {
    const setup = this.setup;
    if (!setup) throw new AiProviderFailure('NotConfigured');
    const messages: ModelMessage[] = [
      { role: 'system', content: request.system },
      { role: 'system', content: request.instructions, providerOptions: setup.cacheOptions },
      { role: 'user', content: request.data },
      ...request.turns.map((t): ModelMessage => ({ role: t.role, content: t.content })),
    ];
    let result;
    try {
      result = await generateText({
        model: setup.model,
        messages,
        allowSystemInMessages: true,
        maxOutputTokens: this.maxOutputTokens,
        timeout: this.timeoutMs,
        maxRetries: 2,
        providerOptions: setup.callOptions(request.effort),
      });
    } catch (error) {
      // APICallError, RetryError, timeouts…: only the class name leaves this method (never messages,
      // which can echo request content).
      throw new AiProviderFailure(error instanceof Error ? error.constructor.name : 'UnknownError');
    }
    const stats = { model: setup.modelId, inputTokens: result.usage.inputTokens ?? null, outputTokens: result.usage.outputTokens ?? null };
    switch (result.finishReason) {
      case 'stop':
        return { outcome: 'completed', text: result.text, stats };
      case 'length':
        return { outcome: 'truncated', text: result.text, stats };
      case 'content-filter':
        return { outcome: 'refused', stats };
      default:
        // 'error', 'interrupted', 'other', 'tool-calls' (no tools are ever sent).
        throw new AiProviderFailure(`finish_${result.finishReason}`);
    }
  }
}
