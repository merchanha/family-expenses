import { Injectable, Logger } from '@nestjs/common';
import Decimal from 'decimal.js';
import { AlertEvaluator } from '../../notifications';
import { calculateGoalFigures } from '../domain/goal-progress';
import { SavingsRepository } from '../domain/savings.repository';

/**
 * After a committed contribution create/update or target edit, hand the goal's figures to the
 * notifications entry point (decision #40). Never fails the write (#26): errors are logged with ids
 * and the error class only.
 */
@Injectable()
export class GoalProgressAlerts {
  private readonly logger = new Logger(GoalProgressAlerts.name);

  constructor(
    private readonly savings: SavingsRepository,
    private readonly alerts: AlertEvaluator,
  ) {}

  async afterProgressChange(householdId: string, goalId: string): Promise<void> {
    try {
      const goal = await this.savings.findGoal(householdId, goalId);
      if (!goal) return;
      const { progressPercent } = calculateGoalFigures(new Decimal(goal.currentAmount), new Decimal(goal.targetAmount));
      await this.alerts.afterGoalProgress(householdId, {
        goalId: goal.id,
        goalName: goal.name,
        archived: goal.status === 'ARCHIVED',
        currentAmount: goal.currentAmount,
        targetAmount: goal.targetAmount,
        progressPercent: progressPercent.toFixed(2),
      });
    } catch (error) {
      const kind = error instanceof Error ? error.constructor.name : typeof error;
      this.logger.error(`Goal alert evaluation failed householdId=${householdId} goalId=${goalId} error=${kind}`);
    }
  }
}
