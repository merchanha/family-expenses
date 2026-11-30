import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { dateOnlyToDate } from '../../../common/period';
import { PrismaService } from '../../../prisma/prisma.service';
import { AiUsageRepository, type AiUsageKind } from '../domain/ai-usage.repository';

@Injectable()
export class PrismaAiUsageRepository extends AiUsageRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  /**
   * One statement, so two concurrent calls can't both take the last unit: the upsert increments
   * only while count < limit (row-locked by ON CONFLICT), and RETURNING is empty at the cap.
   */
  async reserve(householdId: string, day: string, kind: AiUsageKind, limit: number): Promise<boolean> {
    if (limit <= 0) return false;
    const rows = await this.prisma.$queryRaw<{ count: number }[]>(Prisma.sql`
      INSERT INTO "AiUsage" ("id", "householdId", "day", "kind", "count", "updatedAt")
      VALUES (${randomUUID()}, ${householdId}, ${dateOnlyToDate(day)}::date, ${kind}::"AiUsageKind", 1, NOW())
      ON CONFLICT ("householdId", "day", "kind")
      DO UPDATE SET "count" = "AiUsage"."count" + 1, "updatedAt" = NOW()
      WHERE "AiUsage"."count" < ${limit}
      RETURNING "count"`);
    return rows.length === 1;
  }

  async refund(householdId: string, day: string, kind: AiUsageKind): Promise<void> {
    await this.prisma.aiUsage.updateMany({
      where: { householdId, day: dateOnlyToDate(day), kind, count: { gt: 0 } },
      data: { count: { decrement: 1 } },
    });
  }

  async counts(householdId: string, day: string): Promise<Record<AiUsageKind, number>> {
    const rows = await this.prisma.aiUsage.findMany({ where: { householdId, day: dateOnlyToDate(day) }, select: { kind: true, count: true } });
    const out: Record<AiUsageKind, number> = { QUESTION: 0, SUMMARY: 0 };
    for (const r of rows) out[r.kind] = r.count;
    return out;
  }
}
