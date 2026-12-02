import { Injectable } from '@nestjs/common';
import type { AiMonthlySummary, GenerateMonthlySummaryInput } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { Clock } from '../../../common/clock';
import { AiInvalidSummaryError, AiProviderFailure, AiSummaryRefusedError, AiUnavailableError, NothingToSummarizeError } from '../domain/ai-insights.errors';
import { AiTextGenerator } from '../domain/ai-text-generator';
import { AiSummaryRepository } from '../domain/ai-usage.repository';
import { moneyFiguresOf } from '../domain/finance-context';
import { ungroundedAmounts } from '../domain/grounding';
import { localizeFigures } from '../domain/locale-format';
import { parseSummaryOutput, renderDataBlock, SUMMARY_INSTRUCTIONS, summaryRequestTurn, summaryText, SYSTEM_PROMPT } from '../domain/prompts';
import { AiAllowance } from './ai-allowance';
import { logAiCall } from './ai-call-log';
import { FinanceContextAssembler } from './finance-context.assembler';
import { toSummaryResponse } from './get-monthly-summary.query';
import { UserLocaleQuery } from './user-locale.query';

/**
 * POST /ai/monthly-summary (FOR-87, FOR-89, decision #48). On demand only; one SUMMARY unit.
 * Order: provider available → context (future month 422, AI wording) → something to summarize (422, free) →
 * reserve (429) → call → parse + grounding check → upsert. Provider failure → refund + 503; invalid
 * or ungrounded output → refund + 502 AI_INVALID_OUTPUT; a refusal counts (the call was made) and
 * answers 502 AI_REFUSED.
 * P7 (#61): written in the caller's User.locale and cached per household + month + locale; every
 * generation counts one unit of the household's shared daily SUMMARY cap, whatever the language.
 */
@Injectable()
export class GenerateMonthlySummaryUseCase {
  constructor(
    private readonly generator: AiTextGenerator,
    private readonly assembler: FinanceContextAssembler,
    private readonly allowance: AiAllowance,
    private readonly summaries: AiSummaryRepository,
    private readonly clock: Clock,
    private readonly locales: UserLocaleQuery,
  ) {}

  async execute(ctx: HouseholdContext, input: GenerateMonthlySummaryInput): Promise<AiMonthlySummary> {
    if (!this.generator.available) throw new AiUnavailableError();
    const context = await this.assembler.assemble(ctx, input.year, input.month, 'MONTHLY_SUMMARY');
    if (context.totals.transactionCount === 0) throw new NothingToSummarizeError();
    const locale = await this.locales.execute(ctx.userId);

    const reservation = await this.allowance.reserve(ctx, 'SUMMARY');
    const started = Date.now();
    const log = (outcome: Parameters<typeof logAiCall>[0]['outcome'], extra: Partial<Parameters<typeof logAiCall>[0]> = {}) =>
      logAiCall({ householdId: ctx.householdId, kind: 'SUMMARY', outcome, latencyMs: Date.now() - started, ...extra });

    let result;
    try {
      result = await this.generator.generate({
        task: 'MONTHLY_SUMMARY',
        system: SYSTEM_PROMPT,
        instructions: SUMMARY_INSTRUCTIONS[locale],
        data: renderDataBlock(localizeFigures(context, locale)),
        turns: [{ role: 'user', content: summaryRequestTurn(input.year, input.month) }],
        effort: 'low',
      });
    } catch (error) {
      await reservation.refund();
      log('provider_error', { reason: error instanceof AiProviderFailure ? error.reason : 'UnknownError' });
      throw new AiUnavailableError();
    }

    if (result.outcome === 'refused') {
      log('refused', { stats: result.stats });
      throw new AiSummaryRefusedError();
    }
    const content = parseSummaryOutput(result.text);
    if (!content) {
      await reservation.refund();
      log('invalid_output', { stats: result.stats, reason: result.outcome });
      throw new AiInvalidSummaryError();
    }
    if (ungroundedAmounts(summaryText(content), moneyFiguresOf(context)).length > 0) {
      await reservation.refund();
      log('ungrounded', { stats: result.stats });
      throw new AiInvalidSummaryError();
    }

    const stored = { year: input.year, month: input.month, content, generatedAt: this.clock.now() };
    await this.summaries.upsert(ctx.householdId, locale, stored);
    log('ok', { stats: result.stats });
    return toSummaryResponse(stored);
  }
}
