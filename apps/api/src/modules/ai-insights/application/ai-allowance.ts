import { Injectable } from '@nestjs/common';
import type { AiUsage } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { Clock } from '../../../common/clock';
import { nextMidnightInTimeZone, todayInTimeZone } from '../../../common/period';
import { AiLimitReachedError } from '../domain/ai-insights.errors';
import { AiUsageRepository, type AiUsageKind } from '../domain/ai-usage.repository';
import { AiSettings } from './ai-settings';
import { HouseholdTimezoneQuery } from './household-timezone.query';

/** A reserved unit; `refund()` gives it back after a failed provider call (idempotent). */
export interface AiReservation {
  refund(): Promise<void>;
}

/**
 * Decision #46: one allowance per household (both partners share it) per calendar day in the
 * household timezone. A unit is reserved atomically before the provider call and refunded if the
 * call fails; at the cap → 429 with `resetsAt` (next local midnight).
 */
@Injectable()
export class AiAllowance {
  constructor(
    private readonly usage: AiUsageRepository,
    private readonly settings: AiSettings,
    private readonly clock: Clock,
    private readonly timezone: HouseholdTimezoneQuery,
  ) {}

  private async day(householdId: string): Promise<{ day: string; resetsAt: Date }> {
    const now = this.clock.now();
    const tz = await this.timezone.execute(householdId);
    return { day: todayInTimeZone(now, tz), resetsAt: nextMidnightInTimeZone(now, tz) };
  }

  private limitOf(kind: AiUsageKind): number {
    return kind === 'QUESTION' ? this.settings.dailyQuestionLimit : this.settings.dailySummaryLimit;
  }

  async reserve(ctx: HouseholdContext, kind: AiUsageKind): Promise<AiReservation> {
    const { day, resetsAt } = await this.day(ctx.householdId);
    const ok = await this.usage.reserve(ctx.householdId, day, kind, this.limitOf(kind));
    if (!ok) throw new AiLimitReachedError(resetsAt);
    let refunded = false;
    return {
      // Refund the day the unit was reserved on, even if midnight passed during the call.
      refund: async () => {
        if (refunded) return;
        refunded = true;
        await this.usage.refund(ctx.householdId, day, kind);
      },
    };
  }

  async today(ctx: HouseholdContext): Promise<AiUsage> {
    const { day, resetsAt } = await this.day(ctx.householdId);
    const counts = await this.usage.counts(ctx.householdId, day);
    return {
      questionsUsed: counts.QUESTION,
      questionsLimit: this.settings.dailyQuestionLimit,
      summariesUsed: counts.SUMMARY,
      summariesLimit: this.settings.dailySummaryLimit,
      resetsAt: resetsAt.toISOString(),
    };
  }
}
