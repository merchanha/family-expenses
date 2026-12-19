import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientIpThrottlerGuard, isNotCredentialRoute } from './common/throttle';
import { validateEnv, type Env } from './config/env';
import { PrismaModule } from './prisma/prisma.module';
import { CommonModule } from './common/common.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { HealthModule } from './health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { HouseholdsModule } from './modules/households/households.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { SummariesModule } from './modules/summaries/summaries.module';
import { BudgetsModule } from './modules/budgets/budgets.module';
import { FinancialProgressModule } from './modules/financial-progress/financial-progress.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { SavingsModule } from './modules/savings';
import { AiInsightsModule } from './modules/ai-insights';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    // In-memory, per-instance storage: correct on Render's free plan, which runs a single instance (P9).
    // Keyed on the real client IP behind the Pages proxy (ClientIpThrottlerGuard, FOR-113).
    // Global guard: 'default' covers every route; 'auth' / 'refresh' only @CredentialThrottle() routes.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => [
        // Sane per-IP ceiling for everything (FOR-99, #44). Both partners may share one IP.
        {
          name: 'default',
          ttl: config.get('AUTH_THROTTLE_TTL_SECONDS', { infer: true }) * 1000,
          limit: config.get('DEFAULT_THROTTLE_LIMIT', { infer: true }),
        },
        {
          name: 'auth',
          skipIf: isNotCredentialRoute,
          ttl: config.get('AUTH_THROTTLE_TTL_SECONDS', { infer: true }) * 1000,
          limit: config.get('AUTH_THROTTLE_LIMIT', { infer: true }),
        },
        // Session refresh runs on every page load (both partners, several tabs, one IP), so it gets
        // its own, looser bucket. Refresh tokens rotate and reuse revokes the family (FOR-105).
        {
          name: 'refresh',
          skipIf: isNotCredentialRoute,
          ttl: config.get('AUTH_THROTTLE_TTL_SECONDS', { infer: true }) * 1000,
          limit: config.get('AUTH_REFRESH_THROTTLE_LIMIT', { infer: true }),
        },
      ],
    }),
    PrismaModule,
    CommonModule,
    HealthModule,
    AuthModule,
    HouseholdsModule,
    CategoriesModule,
    TransactionsModule,
    SummariesModule,
    BudgetsModule,
    FinancialProgressModule,
    NotificationsModule,
    SavingsModule,
    AiInsightsModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_GUARD, useClass: ClientIpThrottlerGuard },
  ],
})
export class AppModule {}
