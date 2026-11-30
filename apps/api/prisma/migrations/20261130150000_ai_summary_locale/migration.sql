-- P7 decision #61: the AI monthly summary is cached per household + month + locale.
-- Existing summaries were generated in English, so they are backfilled as EN.
ALTER TABLE "AiMonthlySummary" ADD COLUMN "locale" "Locale" NOT NULL DEFAULT 'EN';
ALTER TABLE "AiMonthlySummary" ALTER COLUMN "locale" DROP DEFAULT;

-- DropIndex
DROP INDEX "AiMonthlySummary_householdId_year_month_key";

-- CreateIndex
CREATE UNIQUE INDEX "AiMonthlySummary_householdId_year_month_locale_key" ON "AiMonthlySummary"("householdId", "year", "month", "locale");
