import {
  aiMonthlySummaryResponseSchema,
  aiStatusSchema,
  askQuestionResponseSchema,
  type AiMonthlySummaryResponse,
  type AiStatus,
  type AskQuestionInput,
  type AskQuestionResponse,
  type GenerateMonthlySummaryInput,
} from '@tandem/shared';
import { api } from '@/lib/api';

/** GET /ai/status — always mounted; tells the web whether AI is enabled, usable, and today's usage (PO #45). */
export function getAiStatus(): Promise<AiStatus> {
  return api.get('/ai/status', { schema: aiStatusSchema });
}

/** GET /ai/monthly-summary — the cached summary or null; costs nothing (PO #48). */
export function getMonthlySummary(year: number, month: number): Promise<AiMonthlySummaryResponse> {
  return api.get('/ai/monthly-summary', { schema: aiMonthlySummaryResponseSchema, query: { year, month } });
}

/** POST /ai/monthly-summary — generates (one SUMMARY unit) and replaces the cached one; `summary` is never null. */
export function generateMonthlySummary(input: GenerateMonthlySummaryInput): Promise<AiMonthlySummaryResponse> {
  return api.post('/ai/monthly-summary', input, { schema: aiMonthlySummaryResponseSchema });
}

/** POST /ai/questions — stateless; the client sends the recent history (PO #49). */
export function askQuestion(input: AskQuestionInput): Promise<AskQuestionResponse> {
  return api.post('/ai/questions', input, { schema: askQuestionResponseSchema });
}
