import { Logger } from '@nestjs/common';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { FixedClock } from '../../../common/testing/fakes';
import { RecordingAlertEvaluator } from '../../notifications/testing';
import { InMemorySavingsRepository } from '../__tests__/fakes';
import {
  ContributionDateInFutureError,
  ContributionNotFoundError,
  ContributorNotMemberError,
  SavingsGoalArchivedError,
  SavingsGoalHasContributionsError,
  SavingsGoalNotFoundError,
} from '../domain/savings.errors';
import { ArchiveSavingsGoalUseCase } from './archive-savings-goal.use-case';
import { ContributionRules } from './contribution-rules';
import { CreateContributionUseCase } from './create-contribution.use-case';
import { CreateSavingsGoalUseCase } from './create-savings-goal.use-case';
import { DeleteContributionUseCase } from './delete-contribution.use-case';
import { DeleteSavingsGoalUseCase } from './delete-savings-goal.use-case';
import { GoalProgressAlerts } from './goal-progress-alerts';
import { UnarchiveSavingsGoalUseCase } from './unarchive-savings-goal.use-case';
import { UpdateContributionUseCase } from './update-contribution.use-case';
import { UpdateSavingsGoalUseCase } from './update-savings-goal.use-case';

const ANA: HouseholdContext = { userId: 'ana', householdId: 'hh_a', partnerSlot: 'PARTNER_1', role: 'OWNER' };
const BRUNO: HouseholdContext = { userId: 'bruno', householdId: 'hh_a', partnerSlot: 'PARTNER_2', role: 'MEMBER' };
const CARLA: HouseholdContext = { userId: 'carla', householdId: 'hh_b', partnerSlot: 'PARTNER_1', role: 'OWNER' };
// 2026-11-29 23:30 in Buenos Aires = 2026-11-30 02:30 UTC: "today" is still the 29th locally.
const NOW = new Date('2026-11-30T02:30:00.000Z');

function setup() {
  const repo = new InMemorySavingsRepository();
  repo.members.push({ householdId: 'hh_a', userId: 'ana' }, { householdId: 'hh_a', userId: 'bruno' }, { householdId: 'hh_b', userId: 'carla' });
  const alerts = new RecordingAlertEvaluator();
  const goalAlerts = new GoalProgressAlerts(repo, alerts);
  const rules = new ContributionRules(repo, new FixedClock(NOW));
  const t = {
    repo,
    alerts,
    createGoal: new CreateSavingsGoalUseCase(repo),
    updateGoal: new UpdateSavingsGoalUseCase(repo, goalAlerts),
    deleteGoal: new DeleteSavingsGoalUseCase(repo),
    archive: new ArchiveSavingsGoalUseCase(repo),
    unarchive: new UnarchiveSavingsGoalUseCase(repo),
    contribute: new CreateContributionUseCase(repo, rules, goalAlerts),
    editContribution: new UpdateContributionUseCase(repo, rules, goalAlerts),
    removeContribution: new DeleteContributionUseCase(repo, rules),
  };
  const goal = (id: string) => repo.goals.find((g) => g.id === id)!;
  const newGoal = (target = '1000.00') => t.createGoal.execute(ANA, { name: 'Vacation', targetAmount: target });
  return { ...t, goal, newGoal };
}

describe('savings goals use cases', () => {
  it('creates an ACTIVE goal with household currency, 0 saved and defaults', async () => {
    const t = setup();
    const id = await t.createGoal.execute(ANA, { name: 'Safety Net', targetAmount: '500000', splitPartner1Percent: 60 });
    expect(t.goal(id)).toMatchObject({
      householdId: 'hh_a',
      status: 'ACTIVE',
      currentAmount: '0.00',
      targetAmount: '500000.00',
      currency: 'ARS',
      description: null,
      targetDate: null,
      splitPartner1Percent: 60,
    });
    expect(t.alerts.goals).toHaveLength(0); // create never alerts
  });

  it('target edits re-derive status both ways and trigger the milestone check', async () => {
    const t = setup();
    const id = await t.newGoal('1000.00');
    await t.contribute.execute(ANA, id, { amount: '600.00' });
    await t.updateGoal.execute(ANA, id, { targetAmount: '500.00' }); // lowering completes
    expect(t.goal(id).status).toBe('COMPLETED');
    expect(t.alerts.goals.at(-1)?.goal).toMatchObject({ progressPercent: '120.00', targetAmount: '500.00', archived: false });
    await t.updateGoal.execute(ANA, id, { targetAmount: '2000.00' }); // raising reverts
    expect(t.goal(id).status).toBe('ACTIVE');
    const calls = t.alerts.goals.length;
    await t.updateGoal.execute(ANA, id, { name: 'Trip' }); // no target change → no evaluation
    expect(t.alerts.goals).toHaveLength(calls);
  });

  it('another household’s goal is not found everywhere', async () => {
    const t = setup();
    const id = await t.newGoal();
    await expect(t.updateGoal.execute(CARLA, id, { name: 'x' })).rejects.toBeInstanceOf(SavingsGoalNotFoundError);
    await expect(t.archive.execute(CARLA, id)).rejects.toBeInstanceOf(SavingsGoalNotFoundError);
    await expect(t.unarchive.execute(CARLA, id)).rejects.toBeInstanceOf(SavingsGoalNotFoundError);
    await expect(t.deleteGoal.execute(CARLA, id)).rejects.toBeInstanceOf(SavingsGoalNotFoundError);
    await expect(t.contribute.execute(CARLA, id, { amount: '1.00' })).rejects.toBeInstanceOf(SavingsGoalNotFoundError);
    expect(t.repo.contributions).toHaveLength(0);
  });

  it('deletes only goals without contributions (409 otherwise)', async () => {
    const t = setup();
    const empty = await t.newGoal();
    await t.deleteGoal.execute(ANA, empty);
    expect(t.repo.goals).toHaveLength(0);
    const used = await t.newGoal();
    await t.contribute.execute(ANA, used, { amount: '1.00' });
    await expect(t.deleteGoal.execute(BRUNO, used)).rejects.toBeInstanceOf(SavingsGoalHasContributionsError);
  });

  it('archive is manual and sticky; unarchive re-derives', async () => {
    const t = setup();
    const id = await t.newGoal('100.00');
    await t.contribute.execute(ANA, id, { amount: '100.00' });
    expect(t.goal(id).status).toBe('COMPLETED');
    await t.archive.execute(BRUNO, id);
    await t.archive.execute(BRUNO, id); // idempotent
    expect(t.goal(id).status).toBe('ARCHIVED');
    await t.updateGoal.execute(ANA, id, { targetAmount: '50.00' });
    expect(t.goal(id).status).toBe('ARCHIVED'); // target edits keep it archived
    await t.unarchive.execute(ANA, id);
    expect(t.goal(id).status).toBe('COMPLETED');
  });
});

describe('contribution use cases (#35)', () => {
  it('create defaults date to today in the household timezone and contributor to me; recomputes', async () => {
    const t = setup();
    const id = await t.newGoal('1000.00');
    await t.contribute.execute(ANA, id, { amount: '250.10' });
    await t.contribute.execute(BRUNO, id, { amount: '0.20', notes: 'coins' });
    expect(t.repo.contributions.map((c) => [c.userId, c.contributionDate, c.amount])).toEqual([
      ['ana', '2026-11-29', '250.10'],
      ['bruno', '2026-11-29', '0.20'],
    ]);
    expect(t.goal(id)).toMatchObject({ currentAmount: '250.30', status: 'ACTIVE' });
    expect(t.alerts.goals.map((g) => g.goal.progressPercent)).toEqual(['25.01', '25.03']);
  });

  it('rejects a future date (household tz) and a non-member contributor', async () => {
    const t = setup();
    const id = await t.newGoal();
    await expect(t.contribute.execute(ANA, id, { amount: '1.00', contributionDate: '2026-11-30' })).rejects.toBeInstanceOf(ContributionDateInFutureError);
    await expect(t.contribute.execute(ANA, id, { amount: '1.00', contributorId: 'carla' })).rejects.toBeInstanceOf(ContributorNotMemberError);
    await t.contribute.execute(ANA, id, { amount: '1.00', contributorId: 'bruno', contributionDate: '2026-01-15' });
    expect(t.repo.contributions[0]).toMatchObject({ userId: 'bruno', contributionDate: '2026-01-15' });
  });

  it('edit and delete recompute Σ and revert a completed goal; delete never alerts', async () => {
    const t = setup();
    const id = await t.newGoal('100.00');
    await t.contribute.execute(ANA, id, { amount: '60.00' });
    await t.contribute.execute(BRUNO, id, { amount: '40.00' });
    expect(t.goal(id)).toMatchObject({ currentAmount: '100.00', status: 'COMPLETED' });
    const [first, second] = t.repo.contributions;
    await t.editContribution.execute(ANA, id, first.id, { amount: '50.00' });
    expect(t.goal(id)).toMatchObject({ currentAmount: '90.00', status: 'ACTIVE' });
    await t.editContribution.execute(ANA, id, first.id, { contributorId: 'bruno', notes: null });
    expect(t.repo.contributions[0]).toMatchObject({ userId: 'bruno', notes: null });
    const calls = t.alerts.goals.length;
    await t.removeContribution.execute(BRUNO, id, second.id);
    expect(t.goal(id)).toMatchObject({ currentAmount: '50.00', status: 'ACTIVE' });
    expect(t.alerts.goals).toHaveLength(calls);
  });

  it('completed goals accept contributions (progress over 100)', async () => {
    const t = setup();
    const id = await t.newGoal('100.00');
    await t.contribute.execute(ANA, id, { amount: '100.00' });
    await t.contribute.execute(ANA, id, { amount: '50.00' });
    expect(t.goal(id)).toMatchObject({ currentAmount: '150.00', status: 'COMPLETED' });
    expect(t.alerts.goals.at(-1)?.goal.progressPercent).toBe('150.00');
  });

  it('archived goals reject contribution create, update and delete (422)', async () => {
    const t = setup();
    const id = await t.newGoal();
    await t.contribute.execute(ANA, id, { amount: '10.00' });
    const c = t.repo.contributions[0];
    await t.archive.execute(ANA, id);
    await expect(t.contribute.execute(ANA, id, { amount: '1.00' })).rejects.toBeInstanceOf(SavingsGoalArchivedError);
    await expect(t.editContribution.execute(ANA, id, c.id, { amount: '1.00' })).rejects.toBeInstanceOf(SavingsGoalArchivedError);
    await expect(t.removeContribution.execute(ANA, id, c.id)).rejects.toBeInstanceOf(SavingsGoalArchivedError);
    expect(t.goal(id).currentAmount).toBe('10.00');
  });

  it('a contribution of another goal (or household) is not found; edit validates the new date', async () => {
    const t = setup();
    const a = await t.newGoal();
    const b = await t.newGoal();
    await t.contribute.execute(ANA, a, { amount: '10.00' });
    const c = t.repo.contributions[0];
    await expect(t.editContribution.execute(ANA, b, c.id, { amount: '1.00' })).rejects.toBeInstanceOf(ContributionNotFoundError);
    await expect(t.removeContribution.execute(ANA, b, c.id)).rejects.toBeInstanceOf(ContributionNotFoundError);
    await expect(t.editContribution.execute(CARLA, a, c.id, { amount: '1.00' })).rejects.toBeInstanceOf(SavingsGoalNotFoundError);
    await expect(t.editContribution.execute(ANA, a, c.id, { contributionDate: '2027-01-01' })).rejects.toBeInstanceOf(ContributionDateInFutureError);
    await expect(t.editContribution.execute(ANA, a, c.id, { contributorId: 'carla' })).rejects.toBeInstanceOf(ContributorNotMemberError);
    expect(t.goal(a).currentAmount).toBe('10.00');
  });

  it('a failing milestone evaluation never fails the contribution', async () => {
    const t = setup();
    const id = await t.newGoal();
    t.alerts.failGoals = true;
    const spy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await expect(t.contribute.execute(ANA, id, { amount: '500.00' })).resolves.toBeUndefined();
    expect(t.goal(id).currentAmount).toBe('500.00');
    expect(String(spy.mock.calls[0][0])).not.toMatch(/500/);
    spy.mockRestore();
  });
});
