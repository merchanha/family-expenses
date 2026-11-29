import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, UseGuards } from '@nestjs/common';
import {
  aiMonthlySummaryQuerySchema,
  askQuestionSchema,
  generateMonthlySummarySchema,
  type AiMonthlySummaryQuery,
  type AiMonthlySummaryResponse,
  type AiStatus,
  type AskQuestionCommand,
  type AskQuestionResponse,
  type GenerateMonthlySummaryInput,
} from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { CurrentHousehold } from '../../../common/auth/auth.decorators';
import { ZodValidationPipe } from '../../../common/zod-validation.pipe';
import { AskQuestionUseCase } from '../application/ask-question.use-case';
import { GenerateMonthlySummaryUseCase } from '../application/generate-monthly-summary.use-case';
import { GetAiStatusQuery } from '../application/get-ai-status.query';
import { GetMonthlySummaryQuery } from '../application/get-monthly-summary.query';
import { AiEnabledGuard } from './ai-enabled.guard';

/** AI Insights / Tandem Co-pilot (P6). JWT + household guard are global; householdId comes only from it. */
@Controller('ai')
export class AiInsightsController {
  constructor(
    private readonly status: GetAiStatusQuery,
    private readonly getSummary: GetMonthlySummaryQuery,
    private readonly generateSummary: GenerateMonthlySummaryUseCase,
    private readonly askQuestion: AskQuestionUseCase,
  ) {}

  @Get('status')
  getStatus(@CurrentHousehold() ctx: HouseholdContext): Promise<AiStatus> {
    return this.status.execute(ctx);
  }

  @Get('monthly-summary')
  @UseGuards(AiEnabledGuard)
  monthlySummary(
    @CurrentHousehold() ctx: HouseholdContext,
    @Query(new ZodValidationPipe(aiMonthlySummaryQuerySchema)) query: AiMonthlySummaryQuery,
  ): Promise<AiMonthlySummaryResponse> {
    return this.getSummary.execute(ctx, query);
  }

  @Post('monthly-summary')
  @UseGuards(AiEnabledGuard)
  @HttpCode(HttpStatus.OK)
  async generate(
    @CurrentHousehold() ctx: HouseholdContext,
    @Body(new ZodValidationPipe(generateMonthlySummarySchema)) body: GenerateMonthlySummaryInput,
  ): Promise<AiMonthlySummaryResponse> {
    return { summary: await this.generateSummary.execute(ctx, body) };
  }

  @Post('questions')
  @UseGuards(AiEnabledGuard)
  @HttpCode(HttpStatus.OK)
  ask(
    @CurrentHousehold() ctx: HouseholdContext,
    @Body(new ZodValidationPipe(askQuestionSchema)) body: AskQuestionCommand,
  ): Promise<AskQuestionResponse> {
    return this.askQuestion.execute(ctx, body);
  }
}
