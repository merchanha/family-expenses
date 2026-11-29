import { z } from 'zod';
import { apiErrorSchema } from './errors';

/**
 * AI Insights / Tandem Co-pilot contract (P6, decisions #45–#56). Every route lives under `/api/ai`,
 * behind the JWT + household guard. With the flag off every route except `GET /ai/status` is a 404.
 */

export const AiHighlightKind = {
  SPENDING: 'SPENDING',
  BUDGET: 'BUDGET',
  SAVINGS: 'SAVINGS',
  INCOME: 'INCOME',
} as const;
export type AiHighlightKind = (typeof AiHighlightKind)[keyof typeof AiHighlightKind];
export const aiHighlightKindSchema = z.nativeEnum(AiHighlightKind);

/** #50: the AI suggests; people act. No kind implies an automatic change. */
export const AiSuggestionKind = {
  SPENDING_REDUCTION: 'SPENDING_REDUCTION',
  BUDGET_ADJUSTMENT: 'BUDGET_ADJUSTMENT',
  SAVINGS_GOAL: 'SAVINGS_GOAL',
} as const;
export type AiSuggestionKind = (typeof AiSuggestionKind)[keyof typeof AiSuggestionKind];
export const aiSuggestionKindSchema = z.nativeEnum(AiSuggestionKind);

const text = (max: number) => z.string().trim().min(1).max(max);

export const aiSuggestionSchema = z.object({
  kind: aiSuggestionKindSchema,
  title: text(80),
  /** Cites figures from the household data only (#50, #51). */
  rationale: text(300),
});
export type AiSuggestion = z.infer<typeof aiSuggestionSchema>;

export const aiHighlightSchema = z.object({
  kind: aiHighlightKindSchema,
  text: text(200),
});
export type AiHighlight = z.infer<typeof aiHighlightSchema>;

/** What the model must produce for a monthly summary; the API parses provider output with it (#48). */
export const aiSummaryContentSchema = z.object({
  narrative: text(600),
  highlights: z.array(aiHighlightSchema).max(4),
  suggestions: z.array(aiSuggestionSchema).max(3),
});
export type AiSummaryContent = z.infer<typeof aiSummaryContentSchema>;

export const aiMonthlySummarySchema = aiSummaryContentSchema.extend({
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
  /** ISO-8601 UTC. The UI shows "Generated {relative time}"; there is no automatic invalidation. */
  generatedAt: z.string().datetime(),
});
export type AiMonthlySummary = z.infer<typeof aiMonthlySummarySchema>;

const queryInt = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const yearMonthBody = { year: z.number().int().min(2000).max(2100), month: z.number().int().min(1).max(12) };

/** GET /ai/monthly-summary?year=&month= — the cached summary, or null. Never calls the provider. */
export const aiMonthlySummaryQuerySchema = z.object({ year: queryInt(2000, 2100), month: queryInt(1, 12) });
export type AiMonthlySummaryQuery = z.infer<typeof aiMonthlySummaryQuerySchema>;

/** Response of GET and POST /ai/monthly-summary (POST always returns a non-null summary). */
export const aiMonthlySummaryResponseSchema = z.object({ summary: aiMonthlySummarySchema.nullable() });
export type AiMonthlySummaryResponse = z.infer<typeof aiMonthlySummaryResponseSchema>;

/** POST /ai/monthly-summary — generates (one SUMMARY unit), upserts and returns it. */
export const generateMonthlySummarySchema = z.object(yearMonthBody).strict();
export type GenerateMonthlySummaryInput = z.infer<typeof generateMonthlySummarySchema>;

export const AI_QUESTION_MAX_LENGTH = 500;
export const AI_HISTORY_MAX_TURNS = 6;
export const AI_HISTORY_TURN_MAX_LENGTH = 2000;

export const aiChatTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: text(AI_HISTORY_TURN_MAX_LENGTH),
});
export type AiChatTurn = z.infer<typeof aiChatTurnSchema>;

/**
 * POST /ai/questions (#49). Stateless: the conversation lives in browser memory; `history` is the
 * last ≤ 6 turns, oldest first. The answer uses the selected month's data (+ its comparison).
 */
export const askQuestionSchema = z
  .object({
    question: text(AI_QUESTION_MAX_LENGTH),
    ...yearMonthBody,
    history: z.array(aiChatTurnSchema).max(AI_HISTORY_MAX_TURNS).default([]),
  })
  .strict();
export type AskQuestionInput = z.input<typeof askQuestionSchema>;
export type AskQuestionCommand = z.output<typeof askQuestionSchema>;

/**
 * `refused: true` for a provider refusal, an off-topic question or figures the API couldn't verify
 * (#51); `answer` then holds a friendly message to show as a neutral assistant turn. Plain text:
 * render it as text, never as HTML.
 */
export const askQuestionResponseSchema = z.object({ answer: z.string(), refused: z.boolean() });
export type AskQuestionResponse = z.infer<typeof askQuestionResponseSchema>;

export const aiUsageSchema = z.object({
  questionsUsed: z.number().int(),
  questionsLimit: z.number().int(),
  summariesUsed: z.number().int(),
  summariesLimit: z.number().int(),
  /** Next midnight in the household timezone, ISO-8601 UTC. */
  resetsAt: z.string().datetime(),
});
export type AiUsage = z.infer<typeof aiUsageSchema>;

/**
 * GET /ai/status — always mounted (authenticated + household). `enabled` = feature flag;
 * `available` = a provider is configured (false → generation routes answer 503).
 * `usage` is null when disabled.
 */
export const aiStatusSchema = z.object({
  enabled: z.boolean(),
  available: z.boolean(),
  usage: aiUsageSchema.nullable(),
});
export type AiStatus = z.infer<typeof aiStatusSchema>;

/** 429 body when the household's daily allowance is used up (`error: AI_LIMIT_REACHED`, #46). */
export const aiLimitErrorSchema = apiErrorSchema.extend({ resetsAt: z.string().datetime() });
export type AiLimitError = z.infer<typeof aiLimitErrorSchema>;
