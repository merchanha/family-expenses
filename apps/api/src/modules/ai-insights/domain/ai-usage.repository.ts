import type { AiSummaryContent, Locale } from '@tandem/shared';

export type AiUsageKind = 'QUESTION' | 'SUMMARY';

/**
 * Daily Co-pilot allowance per household (#46). This and the summary cache are the ai-insights
 * module's only writes; neither touches financial data, and the model can't reach them.
 */
export abstract class AiUsageRepository {
  /** Atomically +1 only while count < limit. False = the cap is reached (nothing changed). */
  abstract reserve(householdId: string, day: string, kind: AiUsageKind, limit: number): Promise<boolean>;
  /** −1 (never below 0) after a failed call. */
  abstract refund(householdId: string, day: string, kind: AiUsageKind): Promise<void>;
  abstract counts(householdId: string, day: string): Promise<Record<AiUsageKind, number>>;
}

export interface StoredSummary {
  year: number;
  month: number;
  content: AiSummaryContent;
  generatedAt: Date;
}

/** Cached monthly summary per household + month (#48) + language (#61). No cross-language fallback. */
export abstract class AiSummaryRepository {
  abstract find(householdId: string, year: number, month: number, locale: Locale): Promise<StoredSummary | null>;
  abstract upsert(householdId: string, locale: Locale, summary: StoredSummary): Promise<void>;
}
