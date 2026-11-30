import { Injectable } from '@nestjs/common';
import type { AiMonthlySummary, AiMonthlySummaryQuery, AiMonthlySummaryResponse } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { AiSummaryRepository, type StoredSummary } from '../domain/ai-usage.repository';

export const toSummaryResponse = (s: StoredSummary): AiMonthlySummary => ({
  year: s.year,
  month: s.month,
  ...s.content,
  generatedAt: s.generatedAt.toISOString(),
});

/** GET /ai/monthly-summary — the cached summary or null. Never calls the provider, costs nothing (#48). */
@Injectable()
export class GetMonthlySummaryQuery {
  constructor(private readonly summaries: AiSummaryRepository) {}

  async execute(ctx: HouseholdContext, input: AiMonthlySummaryQuery): Promise<AiMonthlySummaryResponse> {
    const found = await this.summaries.find(ctx.householdId, input.year, input.month);
    return { summary: found ? toSummaryResponse(found) : null };
  }
}
