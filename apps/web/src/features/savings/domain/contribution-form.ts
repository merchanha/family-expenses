import { GOAL_TEXT_MAX, isoDateSchema, positiveMoneyStringSchema, z, type CreateContributionInput, type SavingsContribution } from '@tandem/shared';
import { normalizeMoneyInput, toMoneyInput } from '@/lib/money';

/**
 * Add/Edit contribution form (#35/#42). The date is required in the form (default today) and may
 * not be after today in the household timezone; the API enforces the same rule (422).
 * `today` is a `YYYY-MM-DD` string, so the comparison is a plain calendar-date string compare.
 */
export function contributionFormSchema(today: string) {
  return z
    .object({
      // Messages are chosen on the web by issue kind + field (lib/i18n/zod-issues.ts, PO #63).
      amount: z
        .string()
        .trim()
        .min(1)
        .transform((v) => normalizeMoneyInput(v))
        .pipe(positiveMoneyStringSchema),
      contributionDate: isoDateSchema.refine((d) => d <= today, 'validation:custom.futureDate'),
      contributorId: z.string().min(1),
      notes: z.string().trim().max(GOAL_TEXT_MAX),
    })
    .transform(
      (v): Required<CreateContributionInput> => ({
        amount: v.amount,
        contributionDate: v.contributionDate,
        contributorId: v.contributorId,
        notes: v.notes || null,
      }),
    );
}

export type ContributionFormValues = z.input<ReturnType<typeof contributionFormSchema>>;
export type ContributionFormOutput = z.output<ReturnType<typeof contributionFormSchema>>;

export function contributionFormDefaults(contribution: SavingsContribution | null, today: string, myUserId: string): ContributionFormValues {
  return {
    amount: contribution ? toMoneyInput(contribution.amount) : '',
    contributionDate: contribution?.contributionDate ?? today,
    contributorId: contribution?.contributor.id ?? myUserId,
    notes: contribution?.notes ?? '',
  };
}
