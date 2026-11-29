import type { SavingsGoal } from '@tandem/shared';

/** Pure display rules for goals (#41). Every amount and % is shown as the API returns it. */

export interface GoalSections {
  active: SavingsGoal[];
  completed: SavingsGoal[];
  archived: SavingsGoal[];
}

const byCreated = (a: SavingsGoal, b: SavingsGoal) => a.createdAt.localeCompare(b.createdAt);

/** Active: target date ascending, no date last, then oldest first. Completed and archived: oldest first. */
export function goalSections(goals: SavingsGoal[]): GoalSections {
  const active = goals
    .filter((g) => g.status === 'ACTIVE')
    .sort((a, b) => {
      if (a.targetDate !== b.targetDate) {
        if (!a.targetDate) return 1;
        if (!b.targetDate) return -1;
        return a.targetDate.localeCompare(b.targetDate);
      }
      return byCreated(a, b);
    });
  return {
    active,
    completed: goals.filter((g) => g.status === 'COMPLETED').sort(byCreated),
    archived: goals.filter((g) => g.status === 'ARCHIVED').sort(byCreated),
  };
}

/** "Split 60/40" or "Default (50/50)"; display and planning only (#19, #41). */
export function goalSplitLabel(splitPartner1Percent: number | null, householdDefault: number): string {
  return splitPartner1Percent === null
    ? `Default (${householdDefault}/${100 - householdDefault})`
    : `Split ${splitPartner1Percent}/${100 - splitPartner1Percent}`;
}

/** CSS width of the progress bar: the API's % capped at 100 visually (the text shows the real %). */
export function progressBarWidth(progressPercent: string | null): number {
  if (progressPercent === null) return 0;
  return Math.min(Math.max(Number.parseFloat(progressPercent) || 0, 0), 100);
}
