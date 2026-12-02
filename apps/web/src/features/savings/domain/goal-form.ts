import { GOAL_NAME_MAX, GOAL_TEXT_MAX, goalSplitPercentSchema, isoDateSchema, positiveMoneyStringSchema, z, type CreateSavingsGoalInput, type SavingsGoal } from '@tandem/shared';
import { normalizeMoneyInput, toMoneyInput } from '@/lib/money';

/**
 * Create/Edit goal form (#42): name, target (typed input normalised, kept a string), optional
 * target date, optional description, and the planned split (household default, 50/50 or custom).
 * The output is the shared create body; PATCH sends the same full body.
 */
/** Name suggestions (keys under `savings:form.presets`); the chosen text is stored as the goal name. */
export const GOAL_NAME_PRESETS = ['safetyNet', 'vacation', 'home', 'wedding', 'vehicle'] as const;

export const goalFormSchema = z
  .object({
    // Messages are chosen on the web by issue kind + field (lib/i18n/zod-issues.ts, PO #63).
    name: z.string().trim().min(1).max(GOAL_NAME_MAX),
    targetAmount: z
      .string()
      .trim()
      .min(1)
      .transform((v) => normalizeMoneyInput(v))
      .pipe(positiveMoneyStringSchema),
    targetDate: z.union([z.literal(''), isoDateSchema]),
    description: z.string().trim().max(GOAL_TEXT_MAX),
    splitMode: z.enum(['DEFAULT', 'EVEN', 'CUSTOM']),
    splitPartner1Percent: z.string().trim(),
  })
  .superRefine((v, ctx) => {
    if (v.splitMode !== 'CUSTOM') return;
    const valid = /^\d{1,3}$/.test(v.splitPartner1Percent) && goalSplitPercentSchema.safeParse(Number(v.splitPartner1Percent)).success;
    if (!valid) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['splitPartner1Percent'], message: 'validation:custom.splitPercent' });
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
    targetAmount: goal ? toMoneyInput(goal.targetAmount) : '',
    targetDate: goal?.targetDate ?? '',
    description: goal?.description ?? '',
    splitMode: split === null ? 'DEFAULT' : split === 50 ? 'EVEN' : 'CUSTOM',
    splitPartner1Percent: split === null || split === 50 ? '' : String(split),
  };
}
