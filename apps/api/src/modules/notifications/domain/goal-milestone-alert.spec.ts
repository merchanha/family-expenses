import Decimal from 'decimal.js';
import { goalMilestoneKey, goalMilestoneToCreate, reachedGoalMilestone } from './goal-milestone-alert';

const d = (v: string) => new Decimal(v);

describe('goal milestones (#40)', () => {
  it('key is lifetime per goal', () => {
    expect(goalMilestoneKey('g1', 75)).toBe('goal:g1:75');
  });

  it('reached milestone uses the rounded 2-dp progress', () => {
    expect(reachedGoalMilestone(d('24.99'))).toBeNull();
    expect(reachedGoalMilestone(d('25.00'))).toBe(25);
    expect(reachedGoalMilestone(d('49.99'))).toBe(25);
    expect(reachedGoalMilestone(d('50.00'))).toBe(50);
    expect(reachedGoalMilestone(d('99.99'))).toBe(75);
    expect(reachedGoalMilestone(d('100.00'))).toBe(100);
    expect(reachedGoalMilestone(d('180.00'))).toBe(100);
  });

  it('creates only the highest newly reached milestone', () => {
    expect(goalMilestoneToCreate(d('80.00'), [])).toBe(75); // 10 → 80: only 75
    expect(goalMilestoneToCreate(d('55.00'), [25])).toBe(50);
    expect(goalMilestoneToCreate(d('100.00'), [25, 50])).toBe(100);
  });

  it('never re-fires the same or a lower milestone', () => {
    expect(goalMilestoneToCreate(d('30.00'), [25])).toBeNull();
    expect(goalMilestoneToCreate(d('60.00'), [75])).toBeNull(); // dropped below 75, then climbed to 60
    expect(goalMilestoneToCreate(d('150.00'), [100])).toBeNull();
    expect(goalMilestoneToCreate(d('10.00'), [])).toBeNull();
  });
});
