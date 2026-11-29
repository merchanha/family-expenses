import type {
  ContributionPatch,
  ContributionState,
  DeleteGoalResult,
  GoalPatch,
  GoalState,
  NewContribution,
  NewGoal,
} from './savings-goal';

/**
 * Write-side port. Every method is scoped by householdId. Every write that can change the saved
 * amount or the target runs in ONE DB transaction that locks the goal row, writes, then recomputes
 * currentAmount = Σ contributions and re-derives status (decisions #33, #35). Contribution writes
 * throw SavingsGoalArchivedError if the goal is archived at lock time.
 */
export abstract class SavingsRepository {
  abstract findGoal(householdId: string, goalId: string): Promise<GoalState | null>;
  abstract findContribution(householdId: string, goalId: string, contributionId: string): Promise<ContributionState | null>;
  abstract isMember(householdId: string, userId: string): Promise<boolean>;
  abstract householdSettings(householdId: string): Promise<{ timezone: string; currency: string }>;

  /** Returns the new id. */
  abstract createGoal(goal: NewGoal): Promise<string>;
  /** Re-derives status when the target changes. False when the goal isn't this household's. */
  abstract updateGoal(householdId: string, goalId: string, patch: GoalPatch): Promise<boolean>;
  /** archive → ARCHIVED; unarchive → ACTIVE/COMPLETED re-derived. False when not found. */
  abstract setArchived(householdId: string, goalId: string, archived: boolean): Promise<boolean>;
  /** Deletes only a goal without contributions. */
  abstract deleteGoal(householdId: string, goalId: string): Promise<DeleteGoalResult>;

  /** False when the goal isn't this household's. */
  abstract createContribution(householdId: string, goalId: string, contribution: NewContribution): Promise<boolean>;
  /** False when the contribution isn't on this household's goal. */
  abstract updateContribution(householdId: string, goalId: string, contributionId: string, patch: ContributionPatch): Promise<boolean>;
  abstract deleteContribution(householdId: string, goalId: string, contributionId: string): Promise<boolean>;
}
