import { Logger } from '@nestjs/common';
import type { AiCallStats } from '../domain/ai-text-generator';
import type { AiUsageKind } from '../domain/ai-usage.repository';

export type AiCallOutcome = 'ok' | 'refused' | 'off_topic' | 'ungrounded' | 'invalid_output' | 'provider_error';

const logger = new Logger('AiInsights');

/**
 * Decision #51 rule 6: the only thing logged about an AI call. Never prompts, context, questions,
 * answers, descriptions, amounts, tokens or keys. `reason` is an error class / finish reason name.
 */
export function logAiCall(entry: {
  householdId: string;
  kind: AiUsageKind;
  outcome: AiCallOutcome;
  latencyMs: number;
  stats?: AiCallStats;
  reason?: string;
}): void {
  const line = JSON.stringify({
    event: 'ai_call',
    householdId: entry.householdId,
    kind: entry.kind,
    outcome: entry.outcome,
    model: entry.stats?.model ?? null,
    latencyMs: entry.latencyMs,
    inputTokens: entry.stats?.inputTokens ?? null,
    outputTokens: entry.stats?.outputTokens ?? null,
    ...(entry.reason ? { reason: entry.reason } : {}),
  });
  if (entry.outcome === 'provider_error' || entry.outcome === 'invalid_output') logger.warn(line);
  else logger.log(line);
}
