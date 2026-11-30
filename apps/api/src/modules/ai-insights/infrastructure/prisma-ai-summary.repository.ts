import { Injectable } from '@nestjs/common';
import { aiSummaryContentSchema, type Locale } from '@tandem/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { AiSummaryRepository, type StoredSummary } from '../domain/ai-usage.repository';

@Injectable()
export class PrismaAiSummaryRepository extends AiSummaryRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async find(householdId: string, year: number, month: number, locale: Locale): Promise<StoredSummary | null> {
    const row = await this.prisma.aiMonthlySummary.findUnique({
      where: { householdId_year_month_locale: { householdId, year, month, locale } },
    });
    if (!row) return null;
    // Stored content was validated on write; re-parse so a bad row can never reach the client.
    const content = aiSummaryContentSchema.safeParse(row.content);
    return content.success ? { year: row.year, month: row.month, content: content.data, generatedAt: row.generatedAt } : null;
  }

  async upsert(householdId: string, locale: Locale, s: StoredSummary): Promise<void> {
    await this.prisma.aiMonthlySummary.upsert({
      where: { householdId_year_month_locale: { householdId, year: s.year, month: s.month, locale } },
      create: { householdId, year: s.year, month: s.month, locale, content: s.content, generatedAt: s.generatedAt },
      update: { content: s.content, generatedAt: s.generatedAt },
    });
  }
}
