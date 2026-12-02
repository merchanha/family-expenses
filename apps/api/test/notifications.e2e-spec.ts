import request from 'supertest';
import {
  markAllNotificationsReadResponseSchema,
  notificationListResponseSchema,
  notificationPreferencesSchema,
  unreadNotificationCountResponseSchema,
  type Notification,
} from '@tandem/shared';
import { Clock } from '../src/common/clock';
import { FixedClock } from '../src/common/testing/fakes';
import { AlertFactsReader } from '../src/modules/notifications/domain/notification.repository';
import { acceptInvite, bearer, categoryId, createE2eApp, createHousehold, createTx, E2eContext, invite, registerUser, TestUser } from './helpers';

// "Today" = 2027-03-15 in Buenos Aires. Current month = March 2027; equivalent previous period = Feb 1–15.
const NOW = new Date('2027-03-15T15:00:00.000Z');

describe('Notifications (e2e)', () => {
  let ctx: E2eContext;
  let ana: TestUser, bruno: TestUser, carla: TestUser;
  const cat: Record<string, string> = {};

  const get = (u: TestUser, path: string) => request(ctx.http).get(`/api${path}`).set(bearer(u.accessToken));
  const post = (u: TestUser, path: string, body: object = {}) => request(ctx.http).post(`/api${path}`).set(bearer(u.accessToken)).send(body);
  const putBudget = (u: TestUser, categoryKey: string, amount: string, year = 2027, month = 3) =>
    request(ctx.http).put('/api/budgets').set(bearer(u.accessToken)).send({ categoryId: cat[categoryKey], year, month, amount }).expect(200);
  const expense = (u: TestUser, categoryKey: string, amount: string, transactionDate: string) =>
    createTx(ctx, u, { type: 'EXPENSE', description: `e2e ${categoryKey}`, amount, categoryId: cat[categoryKey], transactionDate });
  const list = async (u: TestUser, qs = ''): Promise<Notification[]> =>
    notificationListResponseSchema.parse((await get(u, `/notifications${qs}`).expect(200)).body).items;
  const unread = async (u: TestUser) => unreadNotificationCountResponseSchema.parse((await get(u, '/notifications/unread-count').expect(200)).body).count;
  const keysOf = async (householdOf: TestUser) => {
    const m = await ctx.prisma.householdMember.findUniqueOrThrow({ where: { userId: householdOf.id } });
    const rows = await ctx.prisma.notification.findMany({ where: { householdId: m.householdId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    return rows.map((r) => r.dedupeKey);
  };

  beforeAll(async () => {
    ctx = await createE2eApp('ntf', (b) => b.overrideProvider(Clock).useValue(new FixedClock(NOW)));
    [ana, bruno, carla] = await Promise.all(['ana', 'bruno', 'carla'].map((l) => registerUser(ctx, l)));
    await createHousehold(ctx, ana, 'A');
    await createHousehold(ctx, carla, 'B');
    await acceptInvite(ctx, bruno, (await invite(ctx, ana, bruno.email)).token);
    const names: Record<string, string> = {
      groceries: 'Groceries & Food',
      rent: 'Rent & Housing',
      transport: 'Transportation',
      utilities: 'Utilities & Services',
      health: 'Healthcare',
      shopping: 'Shopping',
      travel: 'Travel',
      other: 'Other',
      subs: 'Subscriptions',
    };
    for (const [k, n] of Object.entries(names)) cat[k] = await categoryId(ctx, ana, 'EXPENSE', n);
    cat.salary = await categoryId(ctx, ana, 'INCOME', 'Salary');
    cat.carlaGroceries = await categoryId(ctx, carla, 'EXPENSE', 'Groceries & Food');
    // A large previous-period baseline so the household TOTAL alert only fires where a test wants it.
    await expense(ana, 'other', '1000000.00', '2027-02-05');
  });
  afterAll(() => ctx.close());

  describe('budget threshold alerts (P4-002) triggered by writes (P4-004)', () => {
    let groceriesTx: string;

    it('79.99% is silent; reaching 80.00% alerts once, even under repeated writes', async () => {
      await putBudget(ana, 'groceries', '100000.00');
      groceriesTx = await expense(ana, 'groceries', '79990.00', '2027-03-02');
      expect(await keysOf(ana)).toEqual([]);
      await request(ctx.http).patch(`/api/transactions/${groceriesTx}`).set(bearer(bruno.accessToken)).send({ amount: '80000.00' }).expect(200);
      await request(ctx.http).patch(`/api/transactions/${groceriesTx}`).set(bearer(ana.accessToken)).send({ amount: '80000.00' }).expect(200);
      await putBudget(ana, 'groceries', '100000.00');
      expect(await keysOf(ana)).toEqual([`budget:${cat.groceries}:2027-03:80`]);

      const [n] = await list(bruno);
      expect(n).toMatchObject({
        type: 'BUDGET_THRESHOLD',
        title: 'Groceries & Food is at 80% of its budget',
        isRead: false,
        metadata: { categoryId: cat.groceries, categoryName: 'Groceries & Food', year: 2027, month: 3, threshold: 80, utilization: '80.00', spent: '80000.00', budget: '100000.00' },
      });
      expect(n.description.replace(/ /g, ' ')).toBe('$ 80.000,00 of $ 100.000,00 spent in March 2027 (80,00%).');
    });

    it('90 fires next; concurrent writes jumping past 100 create the 100 alert exactly once', async () => {
      await expense(bruno, 'groceries', '15000.00', '2027-03-03'); // 95%
      await Promise.all(Array.from({ length: 5 }, (_, i) => expense(ana, 'groceries', '5000.00', `2027-03-0${4 + i}`))); // 120%
      expect(await keysOf(ana)).toEqual([
        `budget:${cat.groceries}:2027-03:80`,
        `budget:${cat.groceries}:2027-03:90`,
        `budget:${cat.groceries}:2027-03:100`,
      ]);
      const hundred = (await list(ana, '?filter=BUDGET_THRESHOLD'))[0];
      expect(hundred.title).toBe('Groceries & Food has reached its budget');
    });

    it('raising or deleting the budget never retracts; recreating it does not re-fire', async () => {
      const b = await putBudget(ana, 'groceries', '999999.00');
      await request(ctx.http).delete(`/api/budgets/${b.body.id}`).set(bearer(ana.accessToken)).expect(204);
      await putBudget(ana, 'groceries', '100.00');
      expect((await keysOf(ana)).filter((k) => k?.startsWith('budget:'))).toHaveLength(3);
    });

    it('a budget upsert after spending alerts at once (multi-threshold jump → 100 only)', async () => {
      await expense(ana, 'rent', '50000.00', '2027-03-03');
      await putBudget(bruno, 'rent', '50000.00');
      expect(await keysOf(ana)).toContain(`budget:${cat.rent}:2027-03:100`);
      expect((await keysOf(ana)).filter((k) => k?.startsWith(`budget:${cat.rent}`))).toHaveLength(1);
    });

    it('copy-previous-month evaluates each copied budget; past months never alert', async () => {
      await putBudget(ana, 'transport', '1000.00', 2027, 2);
      await putBudget(ana, 'health', '10.00', 2027, 2);
      await expense(ana, 'health', '100.00', '2027-02-10'); // past month: 1000% but silent
      await expense(ana, 'transport', '900.00', '2027-03-04');
      expect((await keysOf(ana)).some((k) => k?.includes(cat.health) || k?.includes(cat.transport))).toBe(false);
      const copied = await post(ana, '/budgets/copy-previous-month', { year: 2027, month: 3 }).expect(200);
      expect(copied.body.created).toBe(2);
      const keys = await keysOf(ana);
      expect(keys).toContain(`budget:${cat.transport}:2027-03:90`);
      expect(keys.some((k) => k?.includes(cat.health))).toBe(false);
    });

    it('update evaluates the NEW category-month; delete keeps the alert; income never alerts', async () => {
      await putBudget(ana, 'utilities', '1000.00');
      const tx = await expense(ana, 'utilities', '1000.00', '2027-02-10');
      expect((await keysOf(ana)).some((k) => k?.includes(cat.utilities))).toBe(false);
      await request(ctx.http).patch(`/api/transactions/${tx}`).set(bearer(ana.accessToken)).send({ transactionDate: '2027-03-05' }).expect(200);
      expect(await keysOf(ana)).toContain(`budget:${cat.utilities}:2027-03:100`);
      await request(ctx.http).delete(`/api/transactions/${tx}`).set(bearer(ana.accessToken)).expect(204);
      expect(await keysOf(ana)).toContain(`budget:${cat.utilities}:2027-03:100`);

      const before = (await keysOf(ana)).length;
      await createTx(ctx, ana, { type: 'INCOME', description: 'pay', amount: '5000000.00', categoryId: cat.salary, transactionDate: '2027-03-01' });
      expect(await keysOf(ana)).toHaveLength(before);
    });
  });

  describe('spending increase alerts (P4-003)', () => {
    it('category alert over the equivalent period; distinct from budgets; once per month', async () => {
      await expense(ana, 'shopping', '100000.00', '2027-02-03');
      await expense(ana, 'shopping', '900000.00', '2027-02-20'); // outside Feb 1–15: ignored
      await expense(ana, 'shopping', '130000.00', '2027-03-10');
      await expense(ana, 'shopping', '1.00', '2027-03-11'); // repeated write: deduped
      const keys = await keysOf(ana);
      expect(keys.filter((k) => k === `spending:${cat.shopping}:2027-03`)).toHaveLength(1);
      expect(keys).not.toContain('spending:total:2027-03');

      const [n] = await list(ana, '?filter=SPENDING_INCREASE');
      expect(n).toMatchObject({
        type: 'SPENDING_INCREASE',
        title: 'Shopping spending is up 30,00% vs last month',
        metadata: {
          scope: 'CATEGORY',
          categoryId: cat.shopping,
          categoryName: 'Shopping',
          year: 2027,
          month: 3,
          current: '130000.00',
          previous: '100000.00',
          variancePercent: '30.00',
          currentFrom: '2027-03-01',
          currentTo: '2027-03-15',
          previousFrom: '2027-02-01',
          previousTo: '2027-02-15',
        },
      });
      expect(`${n.title} ${n.description}`).not.toMatch(/budget|exceed/i);
    });

    it('previous = 0 never alerts the category; the household total alerts once it is significant', async () => {
      await expense(bruno, 'travel', '1200000.00', '2027-03-12');
      const keys = await keysOf(ana);
      expect(keys).not.toContain(`spending:${cat.travel}:2027-03`);
      expect(keys.filter((k) => k === 'spending:total:2027-03')).toHaveLength(1);
      const total = (await list(ana, '?filter=SPENDING_INCREASE')).find((n) => n.type === 'SPENDING_INCREASE' && n.metadata.scope === 'TOTAL');
      expect(total?.title).toMatch(/^Household spending is up .+% vs last month$/);
      expect(total?.metadata).toMatchObject({ categoryId: null, categoryName: null, previousTo: '2027-02-15' });
    });
  });

  describe('spending increase — previous-month writes re-check the baseline (#25 trigger rule)', () => {
    it('deleting a previous-month expense can make the current month alert', async () => {
      await expense(ana, 'subs', '50000.00', '2027-02-02');
      const big = await expense(ana, 'subs', '30000.00', '2027-02-03');
      await expense(ana, 'subs', '90000.00', '2027-03-02'); // 90000 vs 80000 = +12.5%: silent
      expect(await keysOf(ana)).not.toContain(`spending:${cat.subs}:2027-03`);
      await request(ctx.http).delete(`/api/transactions/${big}`).set(bearer(ana.accessToken)).expect(204);
      // 90000 vs 50000 = +80%, Δ 40000 → alert.
      expect(await keysOf(ana)).toContain(`spending:${cat.subs}:2027-03`);
      const n = (await list(ana, '?filter=SPENDING_INCREASE')).find((x) => x.type === 'SPENDING_INCREASE' && x.metadata.categoryId === cat.subs);
      expect(n?.metadata).toMatchObject({ current: '90000.00', previous: '50000.00', variancePercent: '80.00' });
    });
  });

  describe('list, read state, preferences (P4-001, P4-007)', () => {
    it('both partners see the same household alerts; read state is per user', async () => {
      const anaItems = await list(ana);
      const brunoItems = await list(bruno);
      expect(brunoItems.map((n) => n.id)).toEqual(anaItems.map((n) => n.id));
      expect(anaItems.length).toBeGreaterThanOrEqual(8);
      const sorted = [...anaItems].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
      expect(anaItems.map((n) => n.id)).toEqual(sorted.map((n) => n.id));

      const total = anaItems.length;
      expect(await unread(ana)).toBe(total);
      await post(ana, `/notifications/${anaItems[0].id}/read`).expect(204);
      await post(ana, `/notifications/${anaItems[0].id}/read`).expect(204); // idempotent
      expect(await unread(ana)).toBe(total - 1);
      expect(await unread(bruno)).toBe(total);
      expect((await list(ana))[0].isRead).toBe(true);
      expect((await list(bruno))[0].isRead).toBe(false);
      expect((await list(ana, '?filter=UNREAD')).map((n) => n.id)).not.toContain(anaItems[0].id);

      const all = markAllNotificationsReadResponseSchema.parse((await post(bruno, '/notifications/read-all').expect(200)).body);
      expect(all.updated).toBe(total);
      expect(await unread(bruno)).toBe(0);
      expect(await unread(ana)).toBe(total - 1);
      expect((await post(bruno, '/notifications/read-all').expect(200)).body).toEqual({ updated: 0 });
    });

    it('paginates with an opaque cursor; validates query', async () => {
      const all = await list(ana);
      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const qs: string = `?limit=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
        const page = notificationListResponseSchema.parse((await get(ana, `/notifications${qs}`).expect(200)).body);
        expect(page.items.length).toBeLessThanOrEqual(3);
        seen.push(...page.items.map((n) => n.id));
        cursor = page.nextCursor;
      } while (cursor);
      expect(seen).toEqual(all.map((n) => n.id));

      expect((await get(ana, '/notifications?cursor=garbage').expect(400)).body.error).toBe('INVALID_CURSOR');
      await get(ana, '/notifications?limit=51').expect(400);
      await get(ana, '/notifications?filter=PARTNER_ACTIVITY').expect(400);
      await get(ana, '/notifications?filter=GOAL_MILESTONE').expect(200);
    });

    it('preferences: per user, default on; "off" hides that type from my list, filter and count only', async () => {
      expect(notificationPreferencesSchema.parse((await get(ana, '/notifications/preferences').expect(200)).body)).toEqual({
        budgetAlerts: true,
        spendingIncreaseAlerts: true,
        goalAlerts: true,
      });
      const put = (u: TestUser, body: object) => request(ctx.http).put('/api/notifications/preferences').set(bearer(u.accessToken)).send(body);
      await put(ana, { budgetAlerts: false }).expect(400);
      await put(ana, { budgetAlerts: false, spendingIncreaseAlerts: true }).expect(400); // goalAlerts required (#40)
      await put(ana, { budgetAlerts: 'no', spendingIncreaseAlerts: true }).expect(400);
      expect((await put(ana, { budgetAlerts: false, spendingIncreaseAlerts: true, goalAlerts: true }).expect(200)).body).toEqual({
        budgetAlerts: false,
        spendingIncreaseAlerts: true,
        goalAlerts: true,
      });

      const mine = await list(ana);
      expect(mine.length).toBeGreaterThan(0);
      expect(mine.every((n) => n.type === 'SPENDING_INCREASE')).toBe(true);
      expect(await list(ana, '?filter=BUDGET_THRESHOLD')).toEqual([]);
      expect(await unread(ana)).toBe((await list(ana, '?filter=UNREAD')).length);
      expect((await list(bruno, '?filter=BUDGET_THRESHOLD')).length).toBeGreaterThan(0); // partner unaffected

      // Hidden types still get created; turning it back on shows past alerts again.
      await expense(ana, 'other', '1.00', '2027-03-14');
      await putBudget(ana, 'other', '1.00');
      expect(await keysOf(ana)).toContain(`budget:${cat.other}:2027-03:100`);
      expect((await list(ana, '?filter=BUDGET_THRESHOLD')).length).toBe(0);
      await put(ana, { budgetAlerts: true, spendingIncreaseAlerts: true, goalAlerts: true }).expect(200);
      expect((await list(ana, '?filter=BUDGET_THRESHOLD'))[0].metadata).toMatchObject({ categoryId: cat.other });
    });

    it('mark-all-read skips types I hide', async () => {
      const put = (u: TestUser, body: object) => request(ctx.http).put('/api/notifications/preferences').set(bearer(u.accessToken)).send(body);
      await put(ana, { budgetAlerts: true, spendingIncreaseAlerts: false, goalAlerts: true }).expect(200);
      await post(ana, '/notifications/read-all').expect(200);
      await put(ana, { budgetAlerts: true, spendingIncreaseAlerts: true, goalAlerts: true }).expect(200);
      const unreadItems = await list(ana, '?filter=UNREAD');
      expect(unreadItems.length).toBeGreaterThan(0);
      expect(unreadItems.every((n) => n.type === 'SPENDING_INCREASE')).toBe(true);
    });
  });

  describe('household isolation', () => {
    it('another household cannot list, count or mark our notifications (404)', async () => {
      const ours = await list(ana);
      expect(await list(carla)).toEqual([]);
      expect(await unread(carla)).toBe(0);
      const res = await post(carla, `/notifications/${ours[0].id}/read`).expect(404);
      expect(res.body.error).toBe('NOTIFICATION_NOT_FOUND');
      await post(carla, '/notifications/unknown-id/read').expect(404);
      expect((await post(carla, '/notifications/read-all').expect(200)).body).toEqual({ updated: 0 });
      expect(await ctx.prisma.notificationRead.count({ where: { userId: carla.id } })).toBe(0);
      expect(await unread(bruno)).toBeGreaterThanOrEqual(0);
    });

    it("our writes never alert the other household and theirs never count toward ours", async () => {
      await request(ctx.http).put('/api/budgets').set(bearer(carla.accessToken)).send({ categoryId: cat.carlaGroceries, year: 2027, month: 3, amount: '10.00' }).expect(200);
      await createTx(ctx, carla, { type: 'EXPENSE', description: 'b', amount: '8.00', categoryId: cat.carlaGroceries, transactionDate: '2027-03-10' });
      expect(await keysOf(carla)).toEqual([`budget:${cat.carlaGroceries}:2027-03:80`]);
      expect((await list(carla)).map((n) => n.title)).toEqual(['Groceries & Food is at 80% of its budget']);
      expect((await list(ana)).some((n) => n.type === 'BUDGET_THRESHOLD' && n.metadata.categoryId === cat.carlaGroceries)).toBe(false);
    });

    it('requires authentication', async () => {
      await request(ctx.http).get('/api/notifications').expect(401);
      await request(ctx.http).get('/api/notifications/unread-count').expect(401);
      await request(ctx.http).post('/api/notifications/read-all').expect(401);
      await request(ctx.http).get('/api/notifications/preferences').expect(401);
    });
  });

  describe('structured alert values (P7, FOR-118)', () => {
    it('new rows store versioned raw values; the English title/description are still written', async () => {
      const m = await ctx.prisma.householdMember.findUniqueOrThrow({ where: { userId: ana.id } });
      const rows = await ctx.prisma.notification.findMany({ where: { householdId: m.householdId } });
      expect(new Set(rows.map((r) => r.type))).toEqual(new Set(['BUDGET_THRESHOLD', 'SPENDING_INCREASE']));
      for (const r of rows) {
        expect(r.metadata).toMatchObject({ version: 1, currency: 'ARS' });
        expect(JSON.stringify(r.metadata)).not.toMatch(/\$|%/);
        expect(r.title).not.toBe('');
        expect(r.description).not.toBe('');
      }
      for (const n of await list(ana)) expect(n.metadata).toMatchObject({ version: 1, currency: 'ARS' });
    });

    it('a pre-P7 row without values still lists unchanged, keeping its English text (#62)', async () => {
      const m = await ctx.prisma.householdMember.findUniqueOrThrow({ where: { userId: carla.id } });
      const legacy = await ctx.prisma.notification.create({
        data: {
          householdId: m.householdId,
          type: 'BUDGET_THRESHOLD',
          title: 'Legacy is at 90% of its budget',
          description: 'legacy',
          dedupeKey: `legacy:${m.householdId}`,
          metadata: { categoryId: cat.carlaGroceries, categoryName: 'Legacy', year: 2027, month: 3, threshold: 90, utilization: '90.00', spent: '9.00', budget: '10.00' },
        },
      });
      const n = (await list(carla)).find((x) => x.id === legacy.id);
      expect(n).toMatchObject({ title: 'Legacy is at 90% of its budget', description: 'legacy', metadata: { threshold: 90, spent: '9.00' } });
      expect(n?.metadata).not.toHaveProperty('version');
      expect((await list(ana)).some((x) => x.id === legacy.id)).toBe(false);
    });
  });
});

describe('Notifications (e2e) — a failing evaluation never fails the write (#26)', () => {
  let ctx: E2eContext;
  let dana: TestUser;

  class BrokenFacts extends AlertFactsReader {
    householdSettings(): never {
      throw new TypeError('facts unavailable');
    }
    categoryBudgetMonth(): never {
      throw new TypeError('facts unavailable');
    }
    expensesBetween(): never {
      throw new TypeError('facts unavailable');
    }
    categoryNames(): never {
      throw new TypeError('facts unavailable');
    }
  }

  beforeAll(async () => {
    ctx = await createE2eApp('ntf-fail', (b) => b.overrideProvider(Clock).useValue(new FixedClock(NOW)).overrideProvider(AlertFactsReader).useClass(BrokenFacts));
    dana = await registerUser(ctx, 'dana');
    await createHousehold(ctx, dana, 'D');
  });
  afterAll(() => ctx.close());

  it('transaction and budget writes still succeed and persist', async () => {
    const groceries = await categoryId(ctx, dana, 'EXPENSE', 'Groceries & Food');
    await request(ctx.http).put('/api/budgets').set(bearer(dana.accessToken)).send({ categoryId: groceries, year: 2027, month: 3, amount: '10.00' }).expect(200);
    const id = await createTx(ctx, dana, { type: 'EXPENSE', description: 'x', amount: '50.00', categoryId: groceries, transactionDate: '2027-03-10' });
    await request(ctx.http).patch(`/api/transactions/${id}`).set(bearer(dana.accessToken)).send({ amount: '60.00' }).expect(200);
    await request(ctx.http).post('/api/budgets/copy-previous-month').set(bearer(dana.accessToken)).send({ year: 2027, month: 3 }).expect(200);
    await request(ctx.http).delete(`/api/transactions/${id}`).set(bearer(dana.accessToken)).expect(204);
    const m = await ctx.prisma.householdMember.findUniqueOrThrow({ where: { userId: dana.id } });
    expect(await ctx.prisma.notification.count({ where: { householdId: m.householdId } })).toBe(0);
    expect(await ctx.prisma.budget.count({ where: { householdId: m.householdId } })).toBe(1);
  });
});
