import type { SavingsGoalStatus } from '@tandem/shared';

/** What the write side needs to know about a goal. Money as 2-dp decimal strings. */
export interface GoalState {
  id: string;
  name: string;
  status: SavingsGoalStatus;
  targetAmount: string;
  currentAmount: string;
}

export interface NewGoal {
  householdId: string;
  name: string;
  description: string | null;
  targetAmount: string;
  currency: string;
  targetDate: string | null;
  splitPartner1Percent: number | null;
}

export type GoalPatch = Partial<Pick<NewGoal, 'name' | 'description' | 'targetAmount' | 'targetDate' | 'splitPartner1Percent'>>;

export interface ContributionState {
  id: string;
  savingsGoalId: string;
  amount: string;
  /** `YYYY-MM-DD`. */
  contributionDate: string;
  userId: string;
}

export interface NewContribution {
  userId: string;
  amount: string;
  contributionDate: string;
  notes: string | null;
}

export type ContributionPatch = Partial<NewContribution>;

export type DeleteGoalResult = 'DELETED' | 'NOT_FOUND' | 'HAS_CONTRIBUTIONS';
