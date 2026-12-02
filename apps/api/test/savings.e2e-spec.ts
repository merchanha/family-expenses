import request from 'supertest';
import {
  budgetUtilizationResponseSchema,
  contributionListResponseSchema,
  dashboardChartsResponseSchema,
  periodSummaryResponseSchema,
  savingsGoalListResponseSchema,
  savingsGoalSchema,
  type SavingsGoal,
} from '@tandem/shared';
import { todayInTimeZone } from '../src/common/period';
import { acceptInvite, bearer, categoryId, createE2eApp, createHousehold, createTx, E2eContext, invite, registerUser, TestUser } from './helpers';

/** P5 savings goals + contributions (decisions #32–#37, #40) against real Postgres. */
describe('Savings goals (e2e)', () => {
  let ctx: E2eContext;
  let ana: TestUser, bruno: TestUser, carla: TestUser;
  let householdA: string;

  const api = (u: TestUser) => ({
    get: (path: string) => request(ctx.http).get(`/api${path}`).set(bearer(u.accessToken)),
    post: (path: string, body: object = {}) => request(ctx.http).post(`/api${path}`).set(bearer(u.accessToken)).send(body),
    patch: (path: string, body: object) => request(ctx.http).patch(`/api${path}`).set(bearer(u.accessToken)).send(body),
    del: (path: string) => request(ctx.http).delete(`/api${path}`).set(bearer(u.accessToken)),
  });
  const goalOf = (res: request.Response): SavingsGoal => savingsGoalSchema.parse(res.body);
  const createGoal = async (u: TestUser, body: object = {}) =>
    goalOf(await api(u).post('/savings-goals', { name: 'Vacation', targetAmount: '1000.00', ...body }).expect(201));
  const contribute = async (u: TestUser, goalId: string, body: object) =>
    goalOf(await api(u).post(`/savings-goals/${goalId}/contributions`, body).expect(201));
  const contributions = async (u: TestUser, goalId: string) =>
    contributionListResponseSchema.parse((await api(u).get(`/savings-goals/${goalId}/contributions`).expect(200)).body).items;
  const summary = async (u: TestUser, qs: string) =>
    periodSummaryResponseSchema.parse((await api(u).get(`/summaries/period${qs}`).expect(200)).body);
  const milestoneKeys = async (goalId: string) =>
    (await ctx.prisma.notification.findMany({ where: { householdId: householdA, type: 'GOAL_MILESTONE', dedupeKey: { startsWith: `goal:${goalId}:` } }, orderBy: { createdAt: 'asc' } })).map((n) => n.dedupeKey);
  /** currentAmount is always Σ contributions in the DB. */
  const expectConsistent = async (goalId: string) => {
    const goal = await ctx.prisma.savingsGoal.findUniqueOrThrow({ where: { id: goalId } });
    const sum = await ctx.prisma.savingsContribution.aggregate({ where: { savingsGoalId: goalId }, _sum: { amount: true } });
    expect(goal.currentAmount.toFixed(2)).toBe(sum._sum.amount?.toFixed(2) ?? '0.00');
  };

  beforeAll(async () => {
    ctx = await createE2eApp('sav');
    [ana, bruno, carla] = await Promise.all(['ana', 'bruno', 'carla'].map((l) => registerUser(ctx, l)));
    householdA = await createHousehold(ctx, ana, 'A');
    await createHousehold(ctx, carla, 'B');
    await acceptInvite(ctx, bruno, (await invite(ctx, ana, bruno.email)).token);
  });
  afterAll(() => ctx.close());

  describe('goals CRUD (FOR-76)', () => {
    it('creates a goal: trimmed, ARS, ACTIVE, nothing saved; currentAmount from the client is rejected', async () => {
      const g = await createGoal(ana, { name: '  Safety Net ', targetAmount: '500000', targetDate: '2020-01-01', splitPartner1Percent: 60, description: 'Rainy days' });
      expect(g).toMatchObject({
        name: 'Safety Net',
        description: 'Rainy days',
        targetAmount: '500000.00',
        currentAmount: '0.00',
        remainingAmount: '500000.00',
        progressPercent: '0.00',
        status: 'ACTIVE',
        currency: 'ARS',
        targetDate: '2020-01-01', // past dates allowed (#32)
        splitPartner1Percent: 60,
        contributedByPartner: { PARTNER_1: '0.00', PARTNER_2: '0.00' },
        contributionCount: 0,
      });
      await api(ana).post('/savings-goals', { name: 'x', targetAmount: '0' }).expect(400);
      await api(ana).post('/savings-goals', { name: ' ', targetAmount: '1' }).expect(400);
      await api(ana).post('/savings-goals', { name: 'x'.repeat(81), targetAmount: '1' }).expect(400);
      await api(ana).post('/savings-goals', { name: 'x', targetAmount: 100 }).expect(400);
      await api(ana).post('/savings-goals', { name: 'x', targetAmount: '1', splitPartner1Percent: 101 }).expect(400);
      await api(ana).post('/savings-goals', { name: 'x', targetAmount: '1', description: 'd'.repeat(281) }).expect(400);
      await api(ana).patch(`/savings-goals/${g.id}`, { currentAmount: '10.00' }).expect(400);
      await api(ana).patch(`/savings-goals/${g.id}`, { status: 'COMPLETED' }).expect(400);
      await api(ana).patch(`/savings-goals/${g.id}`, {}).expect(400);
    });

    it('edits, lists with summary over non-archived goals, archives/unarchives, and deletes only empty goals', async () => {
      const g = await createGoal(bruno, { name: 'Car', targetAmount: '2000.00' });
      const edited = goalOf(await api(ana).patch(`/savings-goals/${g.id}`, { name: 'Vehicle', targetDate: null, description: null }).expect(200));
      expect(edited).toMatchObject({ name: 'Vehicle', targetDate: null, description: null });
      expect(goalOf(await api(bruno).get(`/savings-goals/${g.id}`).expect(200)).name).toBe('Vehicle');

      await contribute(ana, g.id, { amount: '500.00', contributionDate: '2025-06-01' });
      await api(ana).del(`/savings-goals/${g.id}`).expect(409).expect((r) => expect(r.body.error).toBe('SAVINGS_GOAL_HAS_CONTRIBUTIONS'));

      const archived = goalOf(await api(ana).post(`/savings-goals/${g.id}/archive`).expect(200));
      expect(archived.status).toBe('ARCHIVED');
      expect(goalOf(await api(ana).post(`/savings-goals/${g.id}/archive`).expect(200)).status).toBe('ARCHIVED'); // idempotent
      const list = savingsGoalListResponseSchema.parse((await api(bruno).get('/savings-goals').expect(200)).body);
      expect(list.items.map((i) => i.id)).toContain(g.id); // archived still listed
      // Summary over non-archived goals only: the archived Vehicle (500 saved) is excluded.
      expect(list.summary).toEqual({ totalSaved: '0.00', totalTarget: '500000.00', progressPercent: '0.00' });

      expect(goalOf(await api(ana).post(`/savings-goals/${g.id}/unarchive`).expect(200)).status).toBe('ACTIVE');

      const empty = await createGoal(ana, { name: 'Temp' });
      await api(bruno).del(`/savings-goals/${empty.id}`).expect(204);
      await api(ana).get(`/savings-goals/${empty.id}`).expect(404);
    });
  });

  describe('contributions (FOR-77)', () => {
    it('adds contributions, recomputes Σ in the goal, splits by partner and completes at the target', async () => {
      const g = await createGoal(ana, { name: 'Trip', targetAmount: '100.00' });
      let after = await contribute(ana, g.id, { amount: '60.10', contributionDate: '2025-03-10', notes: 'bonus' });
      expect(after).toMatchObject({ currentAmount: '60.10', remainingAmount: '39.90', progressPercent: '60.10', status: 'ACTIVE', contributionCount: 1 });
      after = await contribute(ana, g.id, { amount: '39.90', contributionDate: '2025-03-12', contributorId: bruno.id });
      expect(after).toMatchObject({
        currentAmount: '100.00',
        remainingAmount: '0.00',
        progressPercent: '100.00',
        status: 'COMPLETED',
        contributedByPartner: { PARTNER_1: '60.10', PARTNER_2: '39.90' },
        contributionCount: 2,
      });
      // Completed goals still accept contributions; default date = today in the household timezone.
      after = await contribute(bruno, g.id, { amount: '20.00' });
      expect(after).toMatchObject({ currentAmount: '120.00', progressPercent: '120.00', status: 'COMPLETED' });

      const items = await contributions(ana, g.id);
      expect(items.map((c) => c.amount)).toEqual(['20.00', '39.90', '60.10']); // contributionDate desc
      expect(items[0]).toMatchObject({ contributionDate: todayInTimeZone(new Date(), 'America/Argentina/Buenos_Aires'), contributor: { id: bruno.id, partnerSlot: 'PARTNER_2' }, notes: null });
      expect(items[2]).toMatchObject({ notes: 'bonus', contributor: { id: ana.id, displayName: 'ana', partnerSlot: 'PARTNER_1' } });
      await expectConsistent(g.id);
    });

    it('edits and deletes contributions with recompute; a completed goal reverts to ACTIVE', async () => {
      const g = await createGoal(ana, { name: 'Edit me', targetAmount: '100.00' });
      await contribute(ana, g.id, { amount: '70.00', contributionDate: '2025-03-01' });
      await contribute(bruno, g.id, { amount: '30.00', contributionDate: '2025-03-02' });
      const [second, first] = await contributions(ana, g.id);
      let after = goalOf(await api(bruno).patch(`/savings-goals/${g.id}/contributions/${first.id}`, { amount: '69.99', contributorId: bruno.id, notes: 'fixed' }).expect(200));
      expect(after).toMatchObject({ currentAmount: '99.99', status: 'ACTIVE', contributedByPartner: { PARTNER_1: '0.00', PARTNER_2: '99.99' } });
      await expectConsistent(g.id);
      after = goalOf(await api(ana).del(`/savings-goals/${g.id}/contributions/${second.id}`).expect(200));
      expect(after).toMatchObject({ currentAmount: '69.99', contributionCount: 1 });
      await expectConsistent(g.id);
      // Raising / lowering the target re-derives status.
      expect(goalOf(await api(ana).patch(`/savings-goals/${g.id}`, { targetAmount: '50.00' }).expect(200)).status).toBe('COMPLETED');
      expect(goalOf(await api(ana).patch(`/savings-goals/${g.id}`, { targetAmount: '70.00' }).expect(200)).status).toBe('ACTIVE');
    });

    it('validates contributions: amount > 0, no future date, contributor must be a member, strict patch', async () => {
      const g = await createGoal(ana, { name: 'Rules' });
      const post = (body: object) => api(ana).post(`/savings-goals/${g.id}/contributions`, body);
      await post({ amount: '0' }).expect(400);
      await post({ amount: '-5.00' }).expect(400);
      await post({ amount: 5 }).expect(400);
      expect((await post({ amount: '1.00', contributionDate: '2999-01-01' }).expect(422)).body.error).toBe('CONTRIBUTION_DATE_IN_FUTURE');
      expect((await post({ amount: '1.00', contributorId: carla.id }).expect(422)).body.error).toBe('CONTRIBUTOR_NOT_MEMBER');
      const after = await contribute(ana, g.id, { amount: '1.00', contributionDate: '2025-01-01' });
      const [c] = await contributions(ana, g.id);
      const patch = (body: object) => api(ana).patch(`/savings-goals/${g.id}/contributions/${c.id}`, body);
      expect((await patch({ contributionDate: '2999-01-01' }).expect(422)).body.error).toBe('CONTRIBUTION_DATE_IN_FUTURE');
      expect((await patch({ contributorId: carla.id }).expect(422)).body.error).toBe('CONTRIBUTOR_NOT_MEMBER');
      await patch({ savingsGoalId: 'other' }).expect(400); // cannot move to another goal
      await patch({}).expect(400);
      // A contribution addressed through another goal of the same household → 404.
      const other = await createGoal(ana, { name: 'Other' });
      expect((await api(ana).patch(`/savings-goals/${other.id}/contributions/${c.id}`, { amount: '2.00' }).expect(404)).body.error).toBe('CONTRIBUTION_NOT_FOUND');
      await api(ana).del(`/savings-goals/${other.id}/contributions/${c.id}`).expect(404);
      expect(goalOf(await api(ana).get(`/savings-goals/${g.id}`).expect(200)).currentAmount).toBe(after.currentAmount);
    });

    it('archived goals: contributions are read-only (422) but still listed', async () => {
      const g = await createGoal(ana, { name: 'Frozen' });
      await contribute(ana, g.id, { amount: '10.00', contributionDate: '2025-02-01' });
      const [c] = await contributions(ana, g.id);
      await api(ana).post(`/savings-goals/${g.id}/archive`).expect(200);
      expect((await api(ana).post(`/savings-goals/${g.id}/contributions`, { amount: '1.00' }).expect(422)).body.error).toBe('SAVINGS_GOAL_ARCHIVED');
      expect((await api(ana).patch(`/savings-goals/${g.id}/contributions/${c.id}`, { amount: '1.00' }).expect(422)).body.error).toBe('SAVINGS_GOAL_ARCHIVED');
      expect((await api(ana).del(`/savings-goals/${g.id}/contributions/${c.id}`).expect(422)).body.error).toBe('SAVINGS_GOAL_ARCHIVED');
      expect(await contributions(bruno, g.id)).toHaveLength(1);
    });

    it('keeps currentAmount consistent under concurrent contributions (row lock)', async () => {
      const g = await createGoal(ana, { name: 'Race', targetAmount: '100000.00' });
      await Promise.all(Array.from({ length: 8 }, (_, i) => api(i % 2 ? bruno : ana).post(`/savings-goals/${g.id}/contributions`, { amount: '12.34', contributionDate: '2025-05-05' }).expect(201)));
      expect(goalOf(await api(ana).get(`/savings-goals/${g.id}`).expect(200)).currentAmount).toBe('98.72');
      await expectConsistent(g.id);
    });
  });

  describe('Available Balance and expense isolation (FOR-78)', () => {
    let groceries: string, salary: string, goalId: string;

    beforeAll(async () => {
      groceries = await categoryId(ctx, ana, 'EXPENSE', 'Groceries & Food');
      salary = await categoryId(ctx, ana, 'INCOME', 'Salary');
      // July 2024 (no other suite data): income 1000 (ana), expenses 300 (bruno).
      await createTx(ctx, ana, { type: 'INCOME', description: 'pay', amount: '1000.00', categoryId: salary, transactionDate: '2024-07-01', paidById: ana.id });
      await createTx(ctx, bruno, { type: 'EXPENSE', description: 'food', amount: '300.00', categoryId: groceries, transactionDate: '2024-07-15', paidById: bruno.id });
      await request(ctx.http).put('/api/budgets').set(bearer(ana.accessToken)).send({ categoryId: groceries, year: 2024, month: 7, amount: '400.00' }).expect(200);
      const g = await createGoal(ana, { name: 'Balance goal', targetAmount: '5000.00' });
      goalId = g.id;
      // Contributions: 100.25 (ana, Jul 1), 50.50 (bruno, Jul 31), boundaries Jun 30 / Aug 1.
      await contribute(ana, goalId, { amount: '100.25', contributionDate: '2024-07-01' });
      await contribute(bruno, goalId, { amount: '50.50', contributionDate: '2024-07-31' });
      await contribute(ana, goalId, { amount: '7.00', contributionDate: '2024-06-30' });
      await contribute(ana, goalId, { amount: '9.00', contributionDate: '2024-08-01' });
    });

    it('adds savingsContributions + availableBalance without touching expenses or savings rate', async () => {
      const s = await summary(ana, '?year=2024&month=7');
      expect(s).toMatchObject({
        income: '1000.00',
        expenses: '300.00',
        netCashFlowBuffer: '700.00',
        savingsRate: '70.00',
        savingsContributions: '150.75',
        availableBalance: '549.25',
        transactionCount: 2,
      });
      expect(await summary(ana, '?from=2024-06-30&to=2024-07-01')).toMatchObject({ savingsContributions: '107.25', availableBalance: '892.75' });
    });

    it('partner filter uses the contributor’s slot', async () => {
      expect(await summary(ana, '?year=2024&month=7&partner=PARTNER_1')).toMatchObject({ income: '1000.00', expenses: '0.00', savingsContributions: '100.25', availableBalance: '899.75' });
      expect(await summary(ana, '?year=2024&month=7&partner=PARTNER_2')).toMatchObject({ income: '0.00', expenses: '300.00', savingsRate: null, savingsContributions: '50.50', availableBalance: '-350.50' });
    });

    it('archived goals still count; deleting a contribution updates the summary', async () => {
      await api(ana).post(`/savings-goals/${goalId}/archive`).expect(200);
      expect((await summary(bruno, '?year=2024&month=7')).savingsContributions).toBe('150.75');
      await api(ana).post(`/savings-goals/${goalId}/unarchive`).expect(200);
      const jul31 = (await contributions(ana, goalId)).find((c) => c.contributionDate === '2024-07-31')!;
      await api(ana).del(`/savings-goals/${goalId}/contributions/${jul31.id}`).expect(200);
      expect(await summary(ana, '?year=2024&month=7')).toMatchObject({ savingsContributions: '100.25', availableBalance: '599.75', expenses: '300.00' });
    });

    it('contributions never appear in transactions, budgets, charts or spending alerts', async () => {
      const txs = (await api(ana).get('/transactions?year=2024&month=7').expect(200)).body.items as { amount: string }[];
      expect(txs.map((t) => t.amount).sort()).toEqual(['1000.00', '300.00']);
      const util = budgetUtilizationResponseSchema.parse((await api(ana).get('/budgets/utilization?year=2024&month=7').expect(200)).body);
      expect(util.summary).toMatchObject({ monthlyAllocation: '400.00', consumed: '300.00' });
      expect(util.items.reduce((n, i) => (i.spent === '0.00' ? n : n + 1), 0)).toBe(1);
      const charts = dashboardChartsResponseSchema.parse((await api(ana).get('/summaries/charts?year=2024&month=7').expect(200)).body);
      expect(charts.totalExpenses).toBe('300.00');
      expect(charts.cashFlowTrajectory.at(-1)).toMatchObject({ cumulativeExpenses: '300.00' });
      const nonGoal = await ctx.prisma.notification.count({ where: { householdId: householdA, type: { in: ['BUDGET_THRESHOLD', 'SPENDING_INCREASE'] } } });
      expect(nonGoal).toBe(0);
      expect(await ctx.prisma.transaction.count({ where: { householdId: householdA } })).toBe(2);
    });
  });

  describe('goal milestone notifications (FOR-79)', () => {
    it('fires the highest new milestone once, never retracts, never re-fires, never for archived goals', async () => {
      const g = await createGoal(ana, { name: 'House', targetAmount: '1000.00' });
      await contribute(ana, g.id, { amount: '100.00', contributionDate: '2025-01-01' }); // 10%
      expect(await milestoneKeys(g.id)).toEqual([]);
      await contribute(ana, g.id, { amount: '700.00', contributionDate: '2025-01-02' }); // 80% → 75 only
      expect(await milestoneKeys(g.id)).toEqual([`goal:${g.id}:75`]);
      const n = await ctx.prisma.notification.findFirstOrThrow({ where: { dedupeKey: `goal:${g.id}:75` } });
      expect(n).toMatchObject({ householdId: householdA, userId: null, title: 'House is 75% funded' });
      expect(n.description.replace(/ /g, ' ')).toBe('$ 800,00 of $ 1.000,00 saved (80,00%).');
      expect(n.metadata).toEqual({ version: 1, currency: 'ARS', goalId: g.id, goalName: 'House', milestone: 75, progressPercent: '80.00', currentAmount: '800.00', targetAmount: '1000.00' });

      // Drop below 75 by deleting, climb back: no re-fire; delete never fires.
      const [latest] = await contributions(ana, g.id);
      await api(ana).del(`/savings-goals/${g.id}/contributions/${latest.id}`).expect(200);
      await contribute(ana, g.id, { amount: '690.00', contributionDate: '2025-01-03' }); // 79%
      expect(await milestoneKeys(g.id)).toEqual([`goal:${g.id}:75`]);

      // Lowering the target reaches 100 (target edit is a trigger).
      await api(bruno).patch(`/savings-goals/${g.id}`, { targetAmount: '790.00' }).expect(200);
      expect(await milestoneKeys(g.id)).toEqual([`goal:${g.id}:75`, `goal:${g.id}:100`]);
      expect((await ctx.prisma.notification.findFirstOrThrow({ where: { dedupeKey: `goal:${g.id}:100` } })).title).toBe('House reached its target');

      // Archived goals never alert.
      const a = await createGoal(ana, { name: 'Archived', targetAmount: '100.00' });
      await contribute(ana, a.id, { amount: '10.00', contributionDate: '2025-01-01' });
      await api(ana).post(`/savings-goals/${a.id}/archive`).expect(200);
      await api(ana).patch(`/savings-goals/${a.id}`, { targetAmount: '10.00' }).expect(200);
      expect(await milestoneKeys(a.id)).toEqual([]);
    });

    it('shows in the GOAL_MILESTONE filter and is hidden by goalAlerts=false for that user only', async () => {
      const list = async (u: TestUser, qs: string) => (await api(u).get(`/notifications${qs}`).expect(200)).body.items as { type: string }[];
      expect((await list(bruno, '?filter=GOAL_MILESTONE')).length).toBeGreaterThan(0);
      expect((await list(bruno, '?filter=GOAL_MILESTONE')).every((n) => n.type === 'GOAL_MILESTONE')).toBe(true);
      const put = (u: TestUser, body: object) => request(ctx.http).put('/api/notifications/preferences').set(bearer(u.accessToken)).send(body);
      await put(ana, { budgetAlerts: true, spendingIncreaseAlerts: true, goalAlerts: false }).expect(200);
      expect(await list(ana, '?filter=GOAL_MILESTONE')).toEqual([]);
      expect((await list(bruno, '?filter=GOAL_MILESTONE')).length).toBeGreaterThan(0);
      await put(ana, { budgetAlerts: true, spendingIncreaseAlerts: true, goalAlerts: true }).expect(200);
      expect((await list(ana, '?filter=GOAL_MILESTONE')).length).toBeGreaterThan(0);
    });
  });

  describe('household isolation', () => {
    it('another household cannot read or change our goals or contributions (404)', async () => {
      const g = await createGoal(ana, { name: 'Private', targetAmount: '100.00' });
      await contribute(ana, g.id, { amount: '10.00', contributionDate: '2025-01-01' });
      const [c] = await contributions(ana, g.id);
      const evil = api(carla);
      for (const res of [
        await evil.get(`/savings-goals/${g.id}`),
        await evil.patch(`/savings-goals/${g.id}`, { name: 'Pwned' }),
        await evil.del(`/savings-goals/${g.id}`),
        await evil.post(`/savings-goals/${g.id}/archive`),
        await evil.post(`/savings-goals/${g.id}/unarchive`),
        await evil.get(`/savings-goals/${g.id}/contributions`),
        await evil.post(`/savings-goals/${g.id}/contributions`, { amount: '1.00' }),
        await evil.patch(`/savings-goals/${g.id}/contributions/${c.id}`, { amount: '1.00' }),
        await evil.del(`/savings-goals/${g.id}/contributions/${c.id}`),
      ]) {
        expect(res.status).toBe(404);
        expect(res.body.error).toBe('SAVINGS_GOAL_NOT_FOUND');
      }
      // Carla's own goal can't be used to reach Ana's contribution either.
      const mine = await createGoal(carla, { name: 'Mine' });
      await evil.patch(`/savings-goals/${mine.id}/contributions/${c.id}`, { amount: '1.00' }).expect(404);
      await evil.del(`/savings-goals/${mine.id}/contributions/${c.id}`).expect(404);
      const carlaList = savingsGoalListResponseSchema.parse((await evil.get('/savings-goals').expect(200)).body);
      expect(carlaList.items.map((i) => i.id)).toEqual([mine.id]);
      // Nothing changed, and Ana's contributions don't leak into Carla's summary.
      expect(goalOf(await api(ana).get(`/savings-goals/${g.id}`).expect(200))).toMatchObject({ name: 'Private', currentAmount: '10.00', status: 'ACTIVE' });
      expect((await summary(carla, '?year=2025&month=1')).savingsContributions).toBe('0.00');
    });

    it('requires authentication', async () => {
      await request(ctx.http).get('/api/savings-goals').expect(401);
      await request(ctx.http).post('/api/savings-goals').send({ name: 'x', targetAmount: '1' }).expect(401);
    });
  });
});
