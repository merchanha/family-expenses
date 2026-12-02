import { Logger } from '@nestjs/common';
import { notificationSchema } from '@tandem/shared';
import { FixedClock } from '../../../common/testing/fakes';
import { FakeAlertFacts, InMemoryNotificationRepository } from '../__tests__/fakes';
import { NotificationAlertEvaluator } from './notification-alert-evaluator';

const HH = 'hh_a';
// 2026-11-21 12:00 in Buenos Aires (UTC−3).
const NOV_21 = new Date('2026-11-21T15:00:00.000Z');

function setup(now = NOV_21) {
  const repo = new InMemoryNotificationRepository();
  const facts = new FakeAlertFacts();
  facts.categories.push(
    { householdId: HH, id: 'groceries', name: 'Groceries & Food' },
    { householdId: HH, id: 'dining', name: 'Dining Out' },
    { householdId: 'hh_b', id: 'b_cat', name: 'Other' },
  );
  const evaluator = new NotificationAlertEvaluator(repo, facts, new FixedClock(now));
  const spend = (categoryId: string, date: string, amount: string, householdId = HH) =>
    facts.expenses.push({ householdId, categoryId, date, amount });
  const touch = (categoryId: string, transactionDate: string) => evaluator.afterExpenseChanges(HH, [{ categoryId, transactionDate }]);
  const keys = () => repo.rows.map((r) => r.dedupeKey);
  return { repo, facts, evaluator, spend, touch, keys };
}

describe('NotificationAlertEvaluator — budget thresholds (#24)', () => {
  it('climbs 80 → 90 → 100 once each, with snapshot copy and typed metadata', async () => {
    const t = setup();
    t.facts.budgets.push({ householdId: HH, categoryId: 'groceries', year: 2026, month: 11, amount: '100000.00' });
    t.spend('groceries', '2026-11-02', '79990.00');
    await t.touch('groceries', '2026-11-02');
    expect(t.repo.rows).toHaveLength(0); // 79.99

    t.spend('groceries', '2026-11-03', '10.00'); // 80.00
    await t.touch('groceries', '2026-11-03');
    await t.touch('groceries', '2026-11-03'); // repeated write: no duplicate
    expect(t.keys()).toEqual(['budget:groceries:2026-11:80']);
    expect(t.repo.rows[0]).toMatchObject({
      type: 'BUDGET_THRESHOLD',
      userId: null,
      title: 'Groceries & Food is at 80% of its budget',
      metadata: {
        version: 1,
        currency: 'ARS',
        categoryId: 'groceries',
        categoryName: 'Groceries & Food',
        year: 2026,
        month: 11,
        threshold: 80,
        utilization: '80.00',
        spent: '80000.00',
        budget: '100000.00',
      },
    });

    t.spend('groceries', '2026-11-04', '10000.00'); // 90.00
    await t.touch('groceries', '2026-11-04');
    t.spend('groceries', '2026-11-05', '10000.00'); // 100.00
    await t.touch('groceries', '2026-11-05');
    expect(t.keys()).toEqual(['budget:groceries:2026-11:80', 'budget:groceries:2026-11:90', 'budget:groceries:2026-11:100']);
    expect(t.repo.rows[2].title).toBe('Groceries & Food has reached its budget');
  });

  it('a jump past several thresholds creates only the highest', async () => {
    const t = setup();
    t.facts.budgets.push({ householdId: HH, categoryId: 'groceries', year: 2026, month: 11, amount: '100.00' });
    t.spend('groceries', '2026-11-10', '105.00');
    await t.touch('groceries', '2026-11-10');
    expect(t.keys()).toEqual(['budget:groceries:2026-11:100']);
  });

  it('budget upsert after spending alerts at once; lowering re-evaluates; raising never retracts', async () => {
    const t = setup();
    t.spend('groceries', '2026-11-10', '850.00');
    t.facts.budgets.push({ householdId: HH, categoryId: 'groceries', year: 2026, month: 11, amount: '1000.00' });
    await t.evaluator.afterBudgetChanges(HH, [{ categoryId: 'groceries', year: 2026, month: 11 }]);
    expect(t.keys()).toEqual(['budget:groceries:2026-11:80']);
    t.facts.budgets[0].amount = '5000.00';
    await t.evaluator.afterBudgetChanges(HH, [{ categoryId: 'groceries', year: 2026, month: 11 }]);
    expect(t.repo.rows).toHaveLength(1);
    t.facts.budgets[0].amount = '800.00';
    await t.evaluator.afterBudgetChanges(HH, [{ categoryId: 'groceries', year: 2026, month: 11 }]);
    expect(t.keys()).toEqual(['budget:groceries:2026-11:80', 'budget:groceries:2026-11:100']);
  });

  it('past and future months never alert; no budget never alerts', async () => {
    const t = setup();
    t.facts.budgets.push(
      { householdId: HH, categoryId: 'groceries', year: 2026, month: 10, amount: '10.00' },
      { householdId: HH, categoryId: 'groceries', year: 2026, month: 12, amount: '10.00' },
    );
    t.spend('groceries', '2026-10-05', '100.00');
    t.spend('groceries', '2026-12-05', '100.00');
    t.spend('dining', '2026-11-05', '100.00');
    await t.touch('groceries', '2026-10-05');
    await t.touch('groceries', '2026-12-05');
    await t.touch('dining', '2026-11-05');
    await t.evaluator.afterBudgetChanges(HH, [
      { categoryId: 'groceries', year: 2026, month: 10 },
      { categoryId: 'groceries', year: 2026, month: 12 },
    ]);
    expect(t.repo.rows).toHaveLength(0);
  });

  it('"current month" is in the household timezone', async () => {
    // 2026-12-01 02:00 UTC is still 2026-11-30 in Buenos Aires.
    const t = setup(new Date('2026-12-01T02:00:00.000Z'));
    t.facts.budgets.push(
      { householdId: HH, categoryId: 'groceries', year: 2026, month: 11, amount: '10.00' },
      { householdId: HH, categoryId: 'groceries', year: 2026, month: 12, amount: '10.00' },
    );
    t.spend('groceries', '2026-11-30', '10.00');
    t.spend('groceries', '2026-12-01', '10.00');
    await t.touch('groceries', '2026-12-01');
    expect(t.repo.rows).toHaveLength(0);
    await t.touch('groceries', '2026-11-30');
    expect(t.keys()).toEqual(['budget:groceries:2026-11:100']);
  });
});

describe('NotificationAlertEvaluator — spending increase (#25)', () => {
  it('category + total alerts over the equivalent period, once per month', async () => {
    const t = setup();
    // Previous equivalent period = Oct 1–21. Oct 22+ does not count.
    t.spend('dining', '2026-10-05', '100000.00');
    t.spend('dining', '2026-10-25', '900000.00');
    t.spend('groceries', '2026-10-05', '300000.00');
    t.spend('dining', '2026-11-05', '130000.00');
    t.spend('groceries', '2026-11-05', '330000.00');
    await t.touch('dining', '2026-11-05');
    // dining +30% (Δ 30000) → category alert. total 400000 → 460000 = +15% (Δ 60000) → total alert.
    expect(t.keys()).toEqual(['spending:dining:2026-11', 'spending:total:2026-11']);
    expect(t.repo.rows[0]).toMatchObject({
      type: 'SPENDING_INCREASE',
      title: 'Dining Out spending is up 30,00% vs last month',
      metadata: {
        version: 1,
        currency: 'ARS',
        scope: 'CATEGORY',
        categoryId: 'dining',
        categoryName: 'Dining Out',
        year: 2026,
        month: 11,
        current: '130000.00',
        previous: '100000.00',
        variancePercent: '30.00',
        currentFrom: '2026-11-01',
        currentTo: '2026-11-21',
        previousFrom: '2026-10-01',
        previousTo: '2026-10-21',
      },
    });
    expect(t.repo.rows[1]).toMatchObject({
      title: 'Household spending is up 15,00% vs last month',
      metadata: { version: 1, currency: 'ARS', scope: 'TOTAL', categoryId: null, categoryName: null, current: '460000.00', previous: '400000.00' },
    });
    expect(t.repo.rows[0].description.replace(/ /g, ' ')).toBe('$ 130.000,00 on Nov 1–21 vs $ 100.000,00 on Oct 1–21.');

    t.spend('dining', '2026-11-06', '500000.00');
    await t.touch('dining', '2026-11-06');
    expect(t.repo.rows).toHaveLength(2); // deduped
  });

  it('previous = 0 or below the minimums → no alert; groceries alone does not alert dining', async () => {
    const t = setup();
    t.spend('dining', '2026-11-05', '900000.00'); // previous 0
    t.spend('groceries', '2026-10-05', '1000.00');
    t.spend('groceries', '2026-11-05', '3000.00'); // +200% but Δ 2000
    await t.touch('dining', '2026-11-05');
    await t.touch('groceries', '2026-11-05');
    expect(t.repo.rows.filter((r) => r.dedupeKey.startsWith('spending:') && r.dedupeKey !== 'spending:total:2026-11')).toHaveLength(0);
  });

  it('a previous-month write (e.g. delete) lowers the baseline and can make the current month alert', async () => {
    const t = setup();
    t.spend('dining', '2026-10-05', '100000.00');
    t.spend('dining', '2026-11-05', '110000.00'); // +10%: silent
    await t.touch('dining', '2026-11-05');
    expect(t.repo.rows).toHaveLength(0);
    t.facts.expenses.splice(0, 1, { householdId: HH, categoryId: 'dining', date: '2026-10-05', amount: '50000.00' }); // edited down
    await t.touch('dining', '2026-10-05');
    // 110000 vs 50000: dining +120% (Δ 60000) and, as the only spend, the household total too.
    expect(t.keys()).toEqual(['spending:dining:2026-11', 'spending:total:2026-11']);
  });

  it('a previous-month write never evaluates budgets; older months evaluate nothing', async () => {
    const t = setup();
    t.facts.budgets.push({ householdId: HH, categoryId: 'dining', year: 2026, month: 11, amount: '1.00' });
    t.spend('dining', '2026-11-05', '100.00');
    t.spend('dining', '2026-09-05', '1.00');
    await t.touch('dining', '2026-10-05');
    await t.touch('dining', '2026-09-05');
    expect(t.repo.rows).toHaveLength(0);
  });

  it('other households never count', async () => {
    const t = setup();
    t.spend('dining', '2026-10-05', '100000.00');
    t.spend('b_cat', '2026-11-05', '999999.00', 'hh_b');
    await t.touch('dining', '2026-11-01');
    expect(t.repo.rows).toHaveLength(0);
  });
});

describe('NotificationAlertEvaluator — failures never escape (#26)', () => {
  beforeEach(() => jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('a failing step is logged with ids + error class only, and the next step still runs', async () => {
    const t = setup();
    t.facts.failBudgetFacts = true;
    t.facts.budgets.push({ householdId: HH, categoryId: 'dining', year: 2026, month: 11, amount: '1.00' });
    t.spend('dining', '2026-10-05', '100000.00');
    t.spend('dining', '2026-11-05', '200000.00');
    await expect(t.touch('dining', '2026-11-05')).resolves.toBeUndefined();
    expect(t.keys()).toEqual(['spending:dining:2026-11', 'spending:total:2026-11']);
    const logged = (Logger.prototype.error as jest.Mock).mock.calls.map((c) => String(c[0]));
    expect(logged).toEqual(['Alert evaluation failed step=budget householdId=hh_a error=TypeError']);
  });

  it('a failing repository resolves instead of throwing', async () => {
    const t = setup();
    t.repo.failCreate = true;
    t.facts.budgets.push({ householdId: HH, categoryId: 'groceries', year: 2026, month: 11, amount: '1.00' });
    t.spend('groceries', '2026-11-05', '5.00');
    await expect(t.touch('groceries', '2026-11-05')).resolves.toBeUndefined();
    await expect(t.evaluator.afterBudgetChanges(HH, [{ categoryId: 'groceries', year: 2026, month: 11 }])).resolves.toBeUndefined();
  });
});

describe('NotificationAlertEvaluator — goal milestones (#40)', () => {
  const goal = (progressPercent: string, extra: Partial<{ archived: boolean; currentAmount: string }> = {}) => ({
    goalId: 'g1',
    goalName: 'Vacation',
    archived: false,
    currentAmount: '0.00',
    targetAmount: '1000.00',
    progressPercent,
    ...extra,
  });

  it('creates the highest reached milestone once, household-wide, with typed metadata and copy', async () => {
    const t = setup();
    await t.evaluator.afterGoalProgress(HH, goal('10.00'));
    expect(t.repo.rows).toHaveLength(0);
    await t.evaluator.afterGoalProgress(HH, goal('80.00', { currentAmount: '800.00' }));
    expect(t.keys()).toEqual(['goal:g1:75']);
    expect(t.repo.rows[0]).toMatchObject({
      type: 'GOAL_MILESTONE',
      userId: null,
      title: 'Vacation is 75% funded',
      metadata: { version: 1, currency: 'ARS', goalId: 'g1', goalName: 'Vacation', milestone: 75, progressPercent: '80.00', currentAmount: '800.00', targetAmount: '1000.00' },
    });
    await t.evaluator.afterGoalProgress(HH, goal('80.00', { currentAmount: '800.00' }));
    expect(t.repo.rows).toHaveLength(1);
  });

  it('never re-fires after dropping below and climbing back; 100 fires once', async () => {
    const t = setup();
    await t.evaluator.afterGoalProgress(HH, goal('55.00'));
    await t.evaluator.afterGoalProgress(HH, goal('20.00'));
    await t.evaluator.afterGoalProgress(HH, goal('60.00'));
    expect(t.keys()).toEqual(['goal:g1:50']);
    await t.evaluator.afterGoalProgress(HH, goal('130.00'));
    await t.evaluator.afterGoalProgress(HH, goal('150.00'));
    expect(t.keys()).toEqual(['goal:g1:50', 'goal:g1:100']);
    expect(t.repo.rows[1].title).toBe('Vacation reached its target');
  });

  it('archived goals never alert; dedupe is per household', async () => {
    const t = setup();
    await t.evaluator.afterGoalProgress(HH, goal('100.00', { archived: true }));
    expect(t.repo.rows).toHaveLength(0);
    await t.evaluator.afterGoalProgress('hh_b', goal('30.00'));
    await t.evaluator.afterGoalProgress(HH, goal('30.00'));
    expect(t.repo.rows.map((r) => r.householdId)).toEqual(['hh_b', HH]);
  });

  it('swallows failures (never fails the contribution write)', async () => {
    const t = setup();
    t.repo.failCreate = true;
    const spy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await expect(t.evaluator.afterGoalProgress(HH, goal('50.00'))).resolves.toBeUndefined();
    expect(spy.mock.calls[0][0]).toMatch(/step=goal householdId=hh_a error=Error/);
    expect(spy.mock.calls[0][0]).not.toMatch(/Vacation|1000/);
    spy.mockRestore();
  });
});

describe('NotificationAlertEvaluator — structured values (P7, FOR-118)', () => {
  const RAW_DECIMAL = /^\d+\.\d{2}$/;
  const RAW_FIELDS: Record<string, readonly string[]> = {
    BUDGET_THRESHOLD: ['utilization', 'spent', 'budget'],
    SPENDING_INCREASE: ['current', 'previous', 'variancePercent'],
    GOAL_MILESTONE: ['progressPercent', 'currentAmount', 'targetAmount'],
  };

  it('every alert type stores versioned values that parse with the shared schema, with raw decimal strings', async () => {
    const t = setup();
    t.facts.budgets.push({ householdId: HH, categoryId: 'groceries', year: 2026, month: 11, amount: '100000.00' });
    t.spend('groceries', '2026-10-05', '300000.00');
    t.spend('groceries', '2026-11-05', '395000.50');
    await t.touch('groceries', '2026-11-05');
    await t.evaluator.afterGoalProgress(HH, {
      goalId: 'g1',
      goalName: 'Vacation',
      progressPercent: '50.00',
      currentAmount: '1234567.89',
      targetAmount: '2469135.78',
      archived: false,
    });
    expect(new Set(t.repo.rows.map((r) => r.type))).toEqual(new Set(['BUDGET_THRESHOLD', 'SPENDING_INCREASE', 'GOAL_MILESTONE']));
    for (const row of t.repo.rows) {
      const parsed = notificationSchema.parse({ ...row, id: 'n', isRead: false, createdAt: new Date().toISOString() });
      const metadata = parsed.metadata as Record<string, unknown>;
      expect(metadata).toMatchObject({ version: 1, currency: 'ARS' });
      for (const field of RAW_FIELDS[row.type]) expect(metadata[field]).toMatch(RAW_DECIMAL);
      // Nothing formatted on the server: no currency sign, thousands separators or "%".
      expect(JSON.stringify(metadata)).not.toMatch(/\$|%|\d\.\d{3}[.,]/);
      // The English snapshot is still written as the fallback.
      expect(row.title.length).toBeGreaterThan(0);
      expect(row.description.length).toBeGreaterThan(0);
    }
  });
});
