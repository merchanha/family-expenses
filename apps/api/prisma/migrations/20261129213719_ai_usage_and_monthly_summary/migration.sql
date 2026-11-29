-- CreateEnum
CREATE TYPE "AiUsageKind" AS ENUM ('QUESTION', 'SUMMARY');

-- CreateTable
CREATE TABLE "AiUsage" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "kind" "AiUsageKind" NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiMonthlySummary" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiMonthlySummary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiUsage_householdId_day_kind_key" ON "AiUsage"("householdId", "day", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "AiMonthlySummary_householdId_year_month_key" ON "AiMonthlySummary"("householdId", "year", "month");

-- AddForeignKey
ALTER TABLE "AiUsage" ADD CONSTRAINT "AiUsage_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiMonthlySummary" ADD CONSTRAINT "AiMonthlySummary_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Rules the DB can enforce (Prisma doesn't track CHECKs, so no drift).
ALTER TABLE "AiUsage" ADD CONSTRAINT "AiUsage_count_non_negative" CHECK ("count" >= 0);
ALTER TABLE "AiMonthlySummary" ADD CONSTRAINT "AiMonthlySummary_month_range" CHECK ("month" BETWEEN 1 AND 12);
