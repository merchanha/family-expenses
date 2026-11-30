import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { GetBudgetUtilizationQuery } from '../budgets';
import { GetFinancialProgressQuery } from '../financial-progress';
import { ListSavingsGoalsQuery } from '../savings';
import { GetPeriodSummaryQuery } from '../summaries';
import { AiAllowance } from './application/ai-allowance';
import { AiSettings } from './application/ai-settings';
import { AskQuestionUseCase } from './application/ask-question.use-case';
import { FinanceContextAssembler } from './application/finance-context.assembler';
import { GenerateMonthlySummaryUseCase } from './application/generate-monthly-summary.use-case';
import { GetAiStatusQuery } from './application/get-ai-status.query';
import { GetMonthlySummaryQuery } from './application/get-monthly-summary.query';
import { HouseholdTimezoneQuery } from './application/household-timezone.query';
import { RecentTransactionsQuery } from './application/recent-transactions.query';
import { UserLocaleQuery } from './application/user-locale.query';
import { AiTextGenerator } from './domain/ai-text-generator';
import { AiSummaryRepository, AiUsageRepository } from './domain/ai-usage.repository';
import { AI_MODEL_SETUP, createAiModelSetup } from './infrastructure/ai-model';
import { AiSdkTextGenerator } from './infrastructure/ai-sdk-text-generator';
import { PrismaAiSummaryRepository } from './infrastructure/prisma-ai-summary.repository';
import { PrismaAiUsageRepository } from './infrastructure/prisma-ai-usage.repository';
import { AiEnabledGuard } from './presentation/ai-enabled.guard';
import { AiInsightsController } from './presentation/ai-insights.controller';

/**
 * AI Insights / Tandem Co-pilot (P6). Read-only over financial data: the other features' read
 * queries come in through their barrels (stateless, PrismaService + Clock only) and are provided
 * here; no write use case or financial repository is reachable. The only writes are the usage
 * counter and the summary cache. Exports nothing.
 */
@Module({
  controllers: [AiInsightsController],
  providers: [
    {
      provide: AiSettings,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new AiSettings(
          config.get('AI_INSIGHTS_ENABLED', { infer: true }),
          config.get('AI_DAILY_QUESTION_LIMIT', { infer: true }),
          config.get('AI_DAILY_SUMMARY_LIMIT', { infer: true }),
        ),
    },
    {
      provide: AI_MODEL_SETUP,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        createAiModelSetup({
          AI_INSIGHTS_ENABLED: config.get('AI_INSIGHTS_ENABLED', { infer: true }),
          AI_PROVIDER: config.get('AI_PROVIDER', { infer: true }),
          AI_MODEL: config.get('AI_MODEL', { infer: true }),
          ANTHROPIC_API_KEY: config.get('ANTHROPIC_API_KEY', { infer: true }),
        }),
    },
    { provide: AiTextGenerator, useClass: AiSdkTextGenerator },
    { provide: AiUsageRepository, useClass: PrismaAiUsageRepository },
    { provide: AiSummaryRepository, useClass: PrismaAiSummaryRepository },
    GetPeriodSummaryQuery,
    GetBudgetUtilizationQuery,
    GetFinancialProgressQuery,
    ListSavingsGoalsQuery,
    RecentTransactionsQuery,
    HouseholdTimezoneQuery,
    UserLocaleQuery,
    FinanceContextAssembler,
    AiAllowance,
    AiEnabledGuard,
    GetAiStatusQuery,
    GetMonthlySummaryQuery,
    GenerateMonthlySummaryUseCase,
    AskQuestionUseCase,
  ],
})
export class AiInsightsModule {}
