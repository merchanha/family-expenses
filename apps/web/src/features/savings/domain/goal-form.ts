import { GOAL_NAME_MAX, GOAL_TEXT_MAX, goalSplitPercentSchema, isoDateSchema, positiveMoneyStringSchema, z, type CreateSavingsGoalInput, type SavingsGoal } from '@tandem/shared';
import { normalizeMoneyInput } from '@/lib/money';

/**
 * Create/Edit goal form (#42): name, target (es-AR input normalised, kept a string), optional
 * target date, optional description, and the planned split (household default, 50/50 or custom).
 * The output is the shared create body; PATCH sends the same full body.
 */
export const GOAL_NAME_PRESETS = ['Safety Net', 'Vacation', 'Home Buy', 'Wedding', 'Vehicle'] as const;

export const goalFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(GOAL_NAME_MAX, `Use at most ${GOAL_NAME_MAX} characters`),
    targetAmount: z.string().trim().min(1, 'Target amount is required').transform(normalizeMoneyInput).pipe(positiveMoneyStringSchema),
    targetDate: z.union([z.literal(''), isoDateSchema]),
    description: z.string().trim().max(GOAL_TEXT_MAX, `Use at most ${GOAL_TEXT_MAX} characters`),
    splitMode: z.enum(['DEFAULT', 'EVEN', 'CUSTOM']),
    splitPartner1Percent: z.string().trim(),
  })
  .superRefine((v, ctx) => {
    if (v.splitMode !== 'CUSTOM') return;
    const valid = /^\d{1,3}$/.test(v.splitPartner1Percent) && goalSplitPercentSchema.safeParse(Number(v.splitPartner1Percent)).success;
    if (!valid) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['splitPartner1Percent'], message: 'Use a whole number from 0 to 100' });
  })
  .transform(
    (v): CreateSavingsGoalInput => ({
      name: v.name,
      targetAmount: v.targetAmount,
      targetDate: v.targetDate || null,
      description: v.description || null,
      splitPartner1Percent: v.splitMode === 'DEFAULT' ? null : v.splitMode === 'EVEN' ? 50 : Number(v.splitPartner1Percent),
    }),
  );

export type GoalFormValues = z.input<typeof goalFormSchema>;
export type GoalFormOutput = z.output<typeof goalFormSchema>;

export function goalFormDefaults(goal: SavingsGoal | null): GoalFormValues {
  const split = goal?.splitPartner1Percent ?? null;
  return {
    name: goal?.name ?? '',
    targetAmount: goal?.targetAmount ?? '',
    targetDate: goal?.targetDate ?? '',
    description: goal?.description ?? '',
    splitMode: split === null ? 'DEFAULT' : split === 50 ? 'EVEN' : 'CUSTOM',
    splitPartner1Percent: split === null || split === 50 ? '' : String(split),
  };
}
