import { Injectable } from '@nestjs/common';
import type { AiChatTurn, AskQuestionCommand, AskQuestionResponse } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { AiProviderFailure, AiUnavailableError } from '../domain/ai-insights.errors';
import { AiTextGenerator } from '../domain/ai-text-generator';
import { moneyFiguresOf } from '../domain/finance-context';
import { ungroundedAmounts } from '../domain/grounding';
import { localizeFigures } from '../domain/locale-format';
import { parseQuestionOutput, QUESTION_INSTRUCTIONS, questionTurn, REFUSAL_ANSWER, renderDataBlock, SYSTEM_PROMPT, UNVERIFIED_ANSWER } from '../domain/prompts';
import { AiAllowance } from './ai-allowance';
import { logAiCall, type AiCallOutcome } from './ai-call-log';
import { FinanceContextAssembler } from './finance-context.assembler';
import { UserLocaleQuery } from './user-locale.query';

/** The conversation must open with a user turn; earlier assistant turns are dropped. */
const conversation = (history: readonly AiChatTurn[]): AiChatTurn[] => {
  const first = history.findIndex((t) => t.role === 'user');
  return first < 0 ? [] : history.slice(first);
};

/**
 * POST /ai/questions (FOR-88, decision #49). Stateless: nothing but the usage count is stored.
 * One QUESTION unit, reserved before the call and refunded only when the provider fails (→ 503).
 * Refusals, off-topic redirects and answers with figures not in the data (grounding check, #51)
 * are 200s with `refused: true`, and they count. P7 (#61): answered in the asker's User.locale.
 */
@Injectable()
export class AskQuestionUseCase {
  constructor(
    private readonly generator: AiTextGenerator,
    private readonly assembler: FinanceContextAssembler,
    private readonly allowance: AiAllowance,
    private readonly locales: UserLocaleQuery,
  ) {}

  async execute(ctx: HouseholdContext, input: AskQuestionCommand): Promise<AskQuestionResponse> {
    if (!this.generator.available) throw new AiUnavailableError();
    const context = await this.assembler.assemble(ctx, input.year, input.month, 'QUESTION');
    const locale = await this.locales.execute(ctx.userId);
    const reservation = await this.allowance.reserve(ctx, 'QUESTION');
    const started = Date.now();
    const log = (outcome: AiCallOutcome, extra: Partial<Parameters<typeof logAiCall>[0]> = {}) =>
      logAiCall({ householdId: ctx.householdId, kind: 'QUESTION', outcome, latencyMs: Date.now() - started, ...extra });

    let result;
    try {
      result = await this.generator.generate({
        task: 'QUESTION',
        system: SYSTEM_PROMPT,
        instructions: QUESTION_INSTRUCTIONS[locale],
        data: renderDataBlock(localizeFigures(context, locale)),
        turns: [...conversation(input.history), { role: 'user', content: questionTurn(input.question) }],
        effort: 'low',
      });
    } catch (error) {
      await reservation.refund();
      log('provider_error', { reason: error instanceof AiProviderFailure ? error.reason : 'UnknownError' });
      throw new AiUnavailableError();
    }

    if (result.outcome === 'refused') {
      log('refused', { stats: result.stats });
      return { answer: REFUSAL_ANSWER[locale], refused: true };
    }
    const parsed = parseQuestionOutput(result.text);
    if (!parsed) {
      await reservation.refund();
      log('provider_error', { stats: result.stats, reason: `empty_${result.outcome}` });
      throw new AiUnavailableError();
    }
    if (ungroundedAmounts(parsed.answer, moneyFiguresOf(context)).length > 0) {
      log('ungrounded', { stats: result.stats });
      return { answer: UNVERIFIED_ANSWER[locale], refused: true };
    }
    log(parsed.offTopic ? 'off_topic' : 'ok', { stats: result.stats });
    return { answer: parsed.answer, refused: parsed.offTopic };
  }
}
