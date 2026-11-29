import type {
  BudgetUtilizationResponse,
  FinancialProgressResponse,
  PeriodSummaryResponse,
  SavingsGoal,
  SavingsGoalListResponse,
  TransactionCategory,
} from '@tandem/shared';
import { ApiErrorCode } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { FixedClock } from '../../../common/testing/fakes';
import { FixedTimezone } from '../__tests__/fakes';
import type { GetBudgetUtilizationQuery } from '../../budgets';
import type { GetFinancialProgressQuery } from '../../financial-progress';
import type { ListSavingsGoalsQuery } from '../../savings';
import type { GetPeriodSummaryQuery } from '../../summaries';
import { CONTEXT_LIMITS } from '../domain/finance-context';
import { FinanceContextAssembler } from './finance-context.assembler';
import type { RecentTransactionsQuery, RecentTransactionsResult } from './recent-transactions.query';

const ctx: HouseholdContext = { userId: 'user-ana-id', householdId: 'household-a-id', partnerSlot: 'PARTNER_1', role: 'OWNER' };
const cat = (name: string, id = `cat-${name}-id`): TransactionCategory => ({ id, name, icon: 'x', color: '#fff', type: 'EXPENSE', isActive: true });

const summary: PeriodSummaryResponse = {
  period: { from: '2026-11-01', to: '2026-11-30', year: 2026, month: 11 },
  partner: null,
  currency: 'ARS',
  income: '500000.00',
  expenses: '182345.50',
  netCashFlowBuffer: '317654.50',
  savingsRate: '63.53',
  savingsContributions: '50000.00',
  availableBalance: '267654.50',
  transactionCount: 3,
};

const envelope = (name: string, spent: string, budget: string | null): BudgetUtilizationResponse['items'][number] => ({
  category: cat(name),
  budget: budget ? { id: `budget-${name}-id`, amount: budget, splitPartner1Percent: null } : null,
  spent,
  remaining: budget ? '1.00' : null,
  utilization: budget ? '99.00' : null,
  status: budget ? 'APPROACHING' : null,
  paidBy: { partner1: spent, partner2: '0.00', shared: '0.00' },
});

const budgets = (items: BudgetUtilizationResponse['items']): BudgetUtilizationResponse => ({
  period: summary.period,
  partner: null,
  currency: 'ARS',
  defaultSplitPartner1Percent: 50,
  summary: { monthlyAllocation: '0.00', consumed: '0.00', consumedPercent: null, status: null, remaining: '0.00', budgetCount: 0 },
  items,
});

const progress: FinancialProgressResponse = {
  year: 2026,
  month: 11,
  window: 'MOM',
  partner: null,
  currency: 'ARS',
  current: { from: '2026-11-01', to: '2026-11-29' },
  previous: { from: '2026-10-01', to: '2026-10-29' },
  isPartial: true,
  kpis: {
    totalSpending: { current: '182345.50', previous: '150000.00', changeAmount: '32345.50', changePercent: '21.56' },
    householdIncome: { current: '500000.00', previous: '500000.00', changeAmount: '0.00', changePercent: '0.00' },
    netCashFlowBuffer: { current: '317654.50', previous: '350000.00', changeAmount: '-32345.50', changePercent: '-9.24' },
    savingsRate: { current: '63.53', previous: '70.00', changePoints: '-6.47' },
  },
  trend: [],
  categories: [{ category: cat('Restaurants'), current: '120000.00', previous: '90000.00', varianceAmount: '30000.00', variancePercent: '33.33' }],
};

const goal = (name: string, status: SavingsGoal['status']): SavingsGoal => ({
  id: `goal-${name}-id`,
  name,
  description: 'private note',
  targetAmount: '1000.00',
  currentAmount: '250.00',
  remainingAmount: '750.00',
  progressPercent: '25.00',
  status,
  currency: 'ARS',
  targetDate: '2027-01-01',
  splitPartner1Percent: null,
  contributedByPartner: { PARTNER_1: '250.00', PARTNER_2: '0.00' },
  contributionCount: 1,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
});

const lines: RecentTransactionsResult = {
  partners: [{ slot: 'Partner 1', name: 'Ana' }, { slot: 'Partner 2', name: 'Partner 2' }],
  recentTransactions: { shown: 1, totalInPeriod: 1, items: [{ date: '2026-11-20', type: 'EXPENSE', description: 'Dinner', amount: '120000.00', category: 'Restaurants', paidBy: 'Ana' }] },
};

function setup(opts: { items?: BudgetUtilizationResponse['items']; goals?: SavingsGoal[]; now?: string } = {}) {
  const calls: Record<string, unknown[]> = {};
  const stub = <T>(name: string, value: T) => ({
    execute: async (...args: unknown[]) => {
      calls[name] = args;
      return value;
    },
  });
  const goals: SavingsGoalListResponse = { items: opts.goals ?? [goal('Vacation', 'ACTIVE')], summary: { totalSaved: '0.00', totalTarget: '0.00', progressPercent: null } };
  const assembler = new FinanceContextAssembler(
    stub('summary', summary) as unknown as GetPeriodSummaryQuery,
    stub('budgets', budgets(opts.items ?? [envelope('Groceries', '62345.50', null), envelope('Restaurants', '120000.00', '100000.00')])) as unknown as GetBudgetUtilizationQuery,
    stub('progress', progress) as unknown as GetFinancialProgressQuery,
    stub('goals', goals) as unknown as ListSavingsGoalsQuery,
    stub('lines', lines) as unknown as RecentTransactionsQuery,
    new FixedTimezone('America/Argentina/Buenos_Aires'),
    new FixedClock(new Date(opts.now ?? '2026-11-29T15:00:00.000Z')),
  );
  return { assembler, calls };
}

describe('FinanceContextAssembler (FOR-86, #47)', () => {
  it('copies the figures exactly as the existing modules computed them', async () => {
    const { assembler } = setup();
    const c = await assembler.assemble(ctx, 2026, 11, 'QUESTION');
    expect(c.totals).toEqual({
      income: '500000.00',
      expenses: '182345.50',
      netCashFlowBuffer: '317654.50',
      savingsRatePercent: '63.53',
      savingsContributions: '50000.00',
      availableBalance: '267654.50',
      transactionCount: 3,
    });
    expect(c.comparison.totalSpending).toEqual(progress.kpis.totalSpending);
    expect(c.comparison.savingsRatePercent).toEqual(progress.kpis.savingsRate);
    expect(c.comparison.categories).toEqual([{ name: 'Restaurants', current: '120000.00', previous: '90000.00', changeAmount: '30000.00', changePercent: '33.33' }]);
    expect(c.comparison.isPartialMonth).toBe(true);
    // Highest spend first; budget fields straight from the envelope.
    expect(c.expenseCategories.map((e) => e.name)).toEqual(['Restaurants', 'Groceries']);
    expect(c.expenseCategories[0]).toEqual({ name: 'Restaurants', spent: '120000.00', budget: '100000.00', remaining: '1.00', utilizationPercent: '99.00', status: 'APPROACHING' });
    expect(c.savingsGoals).toEqual([{ name: 'Vacation', target: '1000.00', saved: '250.00', remaining: '750.00', progressPercent: '25.00', targetDate: '2027-01-01', status: 'ACTIVE' }]);
    expect(c.recentTransactions).toEqual(lines.recentTransactions);
    expect(c.period).toEqual({ year: 2026, month: 11, from: '2026-11-01', to: '2026-11-30' });
  });

  it('is scoped to the guard-resolved household, the requested month and the whole household (no partner filter)', async () => {
    const { assembler, calls } = setup();
    await assembler.assemble(ctx, 2026, 11, 'QUESTION');
    expect(calls.summary).toEqual([ctx, { year: 2026, month: 11 }]);
    expect(calls.budgets).toEqual([ctx, { year: 2026, month: 11 }]);
    expect(calls.progress).toEqual([ctx, { year: 2026, month: 11, window: 'MOM' }]);
    expect(calls.goals).toEqual([ctx]);
    expect(calls.lines).toEqual(['household-a-id', '2026-11-01', '2026-11-30']);
    for (const name of ['summary', 'budgets', 'progress']) expect(calls[name][1]).not.toHaveProperty('partner');
  });

  it('a future month (household timezone) → 422 FUTURE_PERIOD with AI wording, before any query runs', async () => {
    // 2026-12-01T02:30Z is still 30 November in Buenos Aires, so December hasn't started there.
    const { assembler, calls } = setup({ now: '2026-12-01T02:30:00.000Z' });
    await expect(assembler.assemble(ctx, 2026, 12, 'MONTHLY_SUMMARY')).rejects.toMatchObject({
      code: ApiErrorCode.FUTURE_PERIOD,
      message: 'AI summaries are available for the current month and earlier.',
    });
    await expect(assembler.assemble(ctx, 2027, 1, 'QUESTION')).rejects.toMatchObject({
      code: ApiErrorCode.FUTURE_PERIOD,
      message: 'Tandem Co-pilot can answer questions about the current month and earlier.',
    });
    expect(calls).toEqual({});
    // The current and past months are fine.
    await expect(assembler.assemble(ctx, 2026, 11, 'MONTHLY_SUMMARY')).resolves.toBeDefined();
    await expect(assembler.assemble(ctx, 2025, 12, 'QUESTION')).resolves.toBeDefined();
  });

  it('never includes ids, emails, goal descriptions or other private fields', async () => {
    const { assembler } = setup();
    const json = JSON.stringify(await assembler.assemble(ctx, 2026, 11, 'QUESTION'));
    expect(json).not.toMatch(/"id"|Id"|-id"|email|private note|token/i);
  });

  it('drops archived goals and empty unbudgeted categories', async () => {
    const { assembler } = setup({
      items: [envelope('Unused', '0.00', null), envelope('Rent', '0.00', '1000.00')],
      goals: [goal('Old', 'ARCHIVED'), goal('Done', 'COMPLETED')],
    });
    const c = await assembler.assemble(ctx, 2026, 11, 'QUESTION');
    expect(c.expenseCategories.map((e) => e.name)).toEqual(['Rent']);
    expect(c.savingsGoals.map((g) => g.name)).toEqual(['Done']);
  });

  it('bounds the size: categories, goals and names', async () => {
    const many = Array.from({ length: 60 }, (_, i) => envelope(`Category ${String(i).padStart(2, '0')} ${'x'.repeat(80)}`, `${i + 1}.00`, null));
    const { assembler } = setup({ items: many, goals: Array.from({ length: 30 }, (_, i) => goal(`Goal ${i}`, 'ACTIVE')) });
    const c = await assembler.assemble(ctx, 2026, 11, 'QUESTION');
    expect(c.expenseCategories).toHaveLength(CONTEXT_LIMITS.categories);
    expect(c.expenseCategories[0].spent).toBe('60.00');
    expect(c.expenseCategories.every((e) => e.name.length <= CONTEXT_LIMITS.nameLength)).toBe(true);
    expect(c.savingsGoals).toHaveLength(CONTEXT_LIMITS.goals);
  });
});
