import type Decimal from 'decimal.js';
import { GOAL_MILESTONES, type GoalMilestone } from '@tandem/shared';

/** `goal:{goalId}:{milestone}` — lifetime of the goal, not per month (decision #40). */
export const goalMilestoneKey = (goalId: string, milestone: GoalMilestone): string => `goal:${goalId}:${milestone}`;

/** Highest milestone reached by the ROUNDED 2-dp progress the goal response shows; null below 25. */
export function reachedGoalMilestone(roundedProgress: Decimal): GoalMilestone | null {
  let reached: GoalMilestone | null = null;
  for (const m of GOAL_MILESTONES) if (roundedProgress.gte(m)) reached = m;
  return reached;
}

/**
 * Decision #40 (same shape as #24): only the highest newly reached milestone, and only if no alert
 * exists for it or a higher one. 10 → 80 creates 75 only; after 100 nothing ever fires again.
 */
export function goalMilestoneToCreate(roundedProgress: Decimal, alreadySent: readonly GoalMilestone[]): GoalMilestone | null {
  const milestone = reachedGoalMilestone(roundedProgress);
  if (milestone === null || alreadySent.some((sent) => sent >= milestone)) return null;
  return milestone;
}
