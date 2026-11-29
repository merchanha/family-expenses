/**
 * Port to the language model (dependency inversion at the real boundary). The adapter wraps the
 * Vercel AI SDK with an injected `LanguageModel` (Anthropic, or the deterministic fake). There is no
 * way to pass tools through this port: the model can only return text (decision #51 rule 1).
 */
export type AiTask = 'MONTHLY_SUMMARY' | 'QUESTION';

export interface AiTextRequest {
  task: AiTask;
  /** Frozen system prompt (cacheable prefix: no ids, dates or household data). */
  system: string;
  /** Frozen task instructions, sent right after the system prompt. */
  instructions: string;
  /** The household data block for this request (#47). */
  data: string;
  /** Conversation turns after the data block, oldest first; the last one is the user's. */
  turns: { role: 'user' | 'assistant'; content: string }[];
  /** Provider hint for reasoning depth; providers without it ignore it. */
  effort: 'low' | 'medium';
}

export interface AiCallStats {
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
}

export type AiTextResult =
  /** `truncated` = stopped at the output-token cap; the text may be cut off. */
  | { outcome: 'completed' | 'truncated'; text: string; stats: AiCallStats }
  /** Provider refusal / content filter (after any provider-side fallback). */
  | { outcome: 'refused'; stats: AiCallStats };

export abstract class AiTextGenerator {
  /** False when the configured provider can't be used (e.g. anthropic without a key, #45). */
  abstract readonly available: boolean;
  /** Throws `AiProviderFailure` on any provider, network or timeout error. */
  abstract generate(request: AiTextRequest): Promise<AiTextResult>;
}
