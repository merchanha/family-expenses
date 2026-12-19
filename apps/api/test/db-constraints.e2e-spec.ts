import { PrismaClient } from '@prisma/client';

/**
 * FOR-113: the rules Zod enforces are also DB CHECK constraints (added in migration
 * 20261114162443_household_timezone_and_checks). Prove they exist in the migrated database.
 */
describe('DB CHECK constraints (e2e)', () => {
  const prisma = new PrismaClient();
  afterAll(() => prisma.$disconnect());

  it.each([
    ['SavingsGoal', 'SavingsGoal_targetAmount_positive', /"targetAmount" > \(0\)::numeric/],
    ['SavingsContribution', 'SavingsContribution_amount_positive', /amount > \(0\)::numeric/],
    ['Household', 'Household_split_range', /"defaultSplitPartner1Percent" >= 0.*"defaultSplitPartner1Percent" <= 100/],
    ['Budget', 'Budget_split_range', /"splitPartner1Percent" >= 0.*"splitPartner1Percent" <= 100/],
    ['SavingsGoal', 'SavingsGoal_split_range', /"splitPartner1Percent" >= 0.*"splitPartner1Percent" <= 100/],
  ])('%s has %s', async (table, name, definition) => {
    const rows = await prisma.$queryRaw<{ def: string }[]>`
      SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c
      WHERE c.contype = 'c' AND c.conname = ${name} AND c.conrelid = ${`"${table}"`}::regclass`;
    expect(rows).toHaveLength(1);
    expect(rows[0].def).toMatch(definition);
  });
});
