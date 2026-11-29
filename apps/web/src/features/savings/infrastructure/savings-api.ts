import {
  contributionListResponseSchema,
  savingsGoalListResponseSchema,
  savingsGoalSchema,
  type ContributionListResponse,
  type CreateContributionInput,
  type CreateSavingsGoalInput,
  type SavingsGoal,
  type SavingsGoalListResponse,
  type UpdateContributionInput,
  type UpdateSavingsGoalInput,
} from '@tandem/shared';
import { api } from '@/lib/api';

const goalPath = (id: string) => `/savings-goals/${encodeURIComponent(id)}`;
const contributionPath = (goalId: string, id: string) => `${goalPath(goalId)}/contributions/${encodeURIComponent(id)}`;

/** GET /savings-goals — every status plus the server summary (#36). */
export function listSavingsGoals(): Promise<SavingsGoalListResponse> {
  return api.get('/savings-goals', { schema: savingsGoalListResponseSchema });
}

export function createSavingsGoal(input: CreateSavingsGoalInput): Promise<SavingsGoal> {
  return api.post('/savings-goals', input, { schema: savingsGoalSchema });
}

export function updateSavingsGoal(id: string, input: UpdateSavingsGoalInput): Promise<SavingsGoal> {
  return api.patch(goalPath(id), input, { schema: savingsGoalSchema });
}

/** 204; 409 SAVINGS_GOAL_HAS_CONTRIBUTIONS when it has contributions (#34). */
export function deleteSavingsGoal(id: string): Promise<void> {
  return api.delete(goalPath(id));
}

export function archiveSavingsGoal(id: string): Promise<SavingsGoal> {
  return api.post(`${goalPath(id)}/archive`, undefined, { schema: savingsGoalSchema });
}

export function unarchiveSavingsGoal(id: string): Promise<SavingsGoal> {
  return api.post(`${goalPath(id)}/unarchive`, undefined, { schema: savingsGoalSchema });
}

/** GET /savings-goals/:id/contributions — newest first, no pagination in P5. */
export function listContributions(goalId: string): Promise<ContributionListResponse> {
  return api.get(`${goalPath(goalId)}/contributions`, { schema: contributionListResponseSchema });
}

/** Contribution writes return the updated goal, so the web never recomputes progress. */
export function createContribution(goalId: string, input: CreateContributionInput): Promise<SavingsGoal> {
  return api.post(`${goalPath(goalId)}/contributions`, input, { schema: savingsGoalSchema });
}

export function updateContribution(goalId: string, id: string, input: UpdateContributionInput): Promise<SavingsGoal> {
  return api.patch(contributionPath(goalId, id), input, { schema: savingsGoalSchema });
}

export function deleteContribution(goalId: string, id: string): Promise<SavingsGoal> {
  return api.delete(contributionPath(goalId, id), { schema: savingsGoalSchema });
}
