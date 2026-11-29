import { z } from 'zod';
import { partnerSlotSchema, savingsGoalStatusSchema } from './enums';
import { positiveMoneyStringSchema } from './money';
import { isoDateSchema } from './periods';

/**
 * Savings goals and contributions (P5, roadmap decisions #32–#36). Goals are household-wide and
 * lifetime. Contributions are NEVER transactions: they don't count as expenses anywhere; they only
 * reduce the Available Balance (BUSINESS_RULES §4/§5). All money and % travel as decimal strings.
 */
export const GOAL_NAME_MAX = 80;
export const GOAL_TEXT_MAX = 280;

const idSchema = z.string().min(1).max(64);

/** Partner 1 share, 0–100; null = household default. Display/planning only (#19, #32). */
export const goalSplitPercentSchema = z.number().int().min(0).max(100);

// ---- Goal requests ----

/**
 * POST /savings-goals (201) → SavingsGoal. currency is always the household's (ARS); currentAmount
 * and status are never accepted from the client (#32/#33). Past targetDate is allowed.
 */
export const createSavingsGoalSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(GOAL_NAME_MAX),
  description: z.string().trim().max(GOAL_TEXT_MAX).nullable().optional(),
  targetAmount: positiveMoneyStringSchema,
  targetDate: isoDateSchema.nullable().optional(),
  splitPartner1Percent: goalSplitPercentSchema.nullable().optional(),
});
export type CreateSavingsGoalInput = z.infer<typeof createSavingsGoalSchema>;

/**
 * PATCH /savings-goals/:id (200) → SavingsGoal. Partial. A target change re-derives
 * ACTIVE/COMPLETED (an archived goal stays ARCHIVED). Allowed on archived goals.
 */
export const updateSavingsGoalSchema = createSavingsGoalSchema
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field');
export type UpdateSavingsGoalInput = z.infer<typeof updateSavingsGoalSchema>;

// DELETE /savings-goals/:id → 204 only with no contributions; else 409 SAVINGS_GOAL_HAS_CONTRIBUTIONS.
// POST /savings-goals/:id/archive → 200 SavingsGoal (idempotent; from ACTIVE or COMPLETED).
// POST /savings-goals/:id/unarchive → 200 SavingsGoal (re-derives ACTIVE/COMPLETED; idempotent).
// Unknown / other household goal → 404 SAVINGS_GOAL_NOT_FOUND everywhere.

// ---- Goal responses ----

export const savingsGoalSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  targetAmount: z.string(),
  /** Σ contributions (server-computed). */
  currentAmount: z.string(),
  /** max(0, target − current). */
  remainingAmount: z.string(),
  /** current / target × 100, half-up 2 dp; may exceed "100.00". */
  progressPercent: z.string(),
  status: savingsGoalStatusSchema,
  currency: z.string(),
  targetDate: isoDateSchema.nullable(),
  splitPartner1Percent: z.number().int().nullable(),
  /** Lifetime actual amounts by the contributor's partner slot. */
  contributedByPartner: z.object({ PARTNER_1: z.string(), PARTNER_2: z.string() }),
  contributionCount: z.number().int().min(0),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type SavingsGoal = z.infer<typeof savingsGoalSchema>;

/** Over NON-archived goals; progressPercent null when totalTarget = 0 (no goals). */
export const savingsGoalsSummarySchema = z.object({
  totalSaved: z.string(),
  totalTarget: z.string(),
  progressPercent: z.string().nullable(),
});
export type SavingsGoalsSummary = z.infer<typeof savingsGoalsSummarySchema>;

/** GET /savings-goals → every status (archived included), sorted createdAt asc. */
export const savingsGoalListResponseSchema = z.object({
  items: z.array(savingsGoalSchema),
  summary: savingsGoalsSummarySchema,
});
export type SavingsGoalListResponse = z.infer<typeof savingsGoalListResponseSchema>;

// ---- Contribution requests ----

/**
 * POST /savings-goals/:id/contributions (201) → the updated SavingsGoal.
 * contributionDate defaults to today (household tz); future → 422 CONTRIBUTION_DATE_IN_FUTURE.
 * contributorId defaults to the caller; non-member → 422 CONTRIBUTOR_NOT_MEMBER.
 * Archived goal → 422 SAVINGS_GOAL_ARCHIVED (also on PATCH / DELETE).
 */
export const createContributionSchema = z.object({
  amount: positiveMoneyStringSchema,
  contributionDate: isoDateSchema.optional(),
  contributorId: idSchema.optional(),
  notes: z.string().trim().max(GOAL_TEXT_MAX).nullable().optional(),
});
export type CreateContributionInput = z.infer<typeof createContributionSchema>;

/** PATCH /savings-goals/:id/contributions/:contributionId (200) → the updated SavingsGoal. */
export const updateContributionSchema = z
  .object({
    amount: positiveMoneyStringSchema,
    contributionDate: isoDateSchema,
    contributorId: idSchema,
    notes: z.string().trim().max(GOAL_TEXT_MAX).nullable(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field');
export type UpdateContributionInput = z.infer<typeof updateContributionSchema>;

// DELETE /savings-goals/:id/contributions/:contributionId → 200 the updated SavingsGoal.
// Unknown contribution, or one of another goal → 404 CONTRIBUTION_NOT_FOUND.

// ---- Contribution responses ----

export const contributionContributorSchema = z.object({
  id: z.string(),
  /** Member displayName ?? user name. */
  displayName: z.string(),
  /** Null only if the user is no longer a member of the household. */
  partnerSlot: partnerSlotSchema.nullable(),
});
export type ContributionContributor = z.infer<typeof contributionContributorSchema>;

export const savingsContributionSchema = z.object({
  id: z.string(),
  amount: z.string(),
  contributionDate: isoDateSchema,
  notes: z.string().nullable(),
  contributor: contributionContributorSchema,
  createdAt: z.string().datetime(),
});
export type SavingsContribution = z.infer<typeof savingsContributionSchema>;

/** GET /savings-goals/:id/contributions → contributionDate desc, createdAt desc (no pagination). */
export const contributionListResponseSchema = z.object({ items: z.array(savingsContributionSchema) });
export type ContributionListResponse = z.infer<typeof contributionListResponseSchema>;
