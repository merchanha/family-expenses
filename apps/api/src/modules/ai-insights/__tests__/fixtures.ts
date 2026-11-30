import type { FinanceContext } from '../domain/finance-context';

/** A small, realistic context (figures as the API modules return them). */
export const sampleContext = (over: Partial<FinanceContext> = {}): FinanceContext => ({
  currency: 'ARS',
  period: { year: 2026, month: 11, from: '2026-11-01', to: '2026-11-30' },
  partners: [
    { slot: 'Partner 1', name: 'Ana' },
    { slot: 'Partner 2', name: 'Bruno' },
  ],
  totals: {
    income: '500000.00',
    expenses: '182345.50',
    netCashFlowBuffer: '317654.50',
    savingsRatePercent: '63.53',
    savingsContributions: '50000.00',
    availableBalance: '267654.50',
    transactionCount: 3,
  },
  expenseCategories: [
    { name: 'Restaurants', spent: '120000.00', budget: '100000.00', remaining: '-20000.00', utilizationPercent: '120.00', status: 'EXCEEDED' },
    { name: 'Groceries', spent: '62345.50', budget: null, remaining: null, utilizationPercent: null, status: null },
  ],
  comparison: {
    currentRange: { from: '2026-11-01', to: '2026-11-29' },
    previousRange: { from: '2026-10-01', to: '2026-10-29' },
    isPartialMonth: true,
    totalSpending: { current: '182345.50', previous: '150000.00', changeAmount: '32345.50', changePercent: '21.56' },
    income: { current: '500000.00', previous: '500000.00', changeAmount: '0.00', changePercent: '0.00' },
    netCashFlowBuffer: { current: '317654.50', previous: '350000.00', changeAmount: '-32345.50', changePercent: '-9.24' },
    savingsRatePercent: { current: '63.53', previous: '70.00', changePoints: '-6.47' },
    categories: [{ name: 'Restaurants', current: '120000.00', previous: '90000.00', changeAmount: '30000.00', changePercent: '33.33' }],
  },
  savingsGoals: [
    { name: 'Vacation', target: '1000000.00', saved: '250000.00', remaining: '750000.00', progressPercent: '25.00', targetDate: null, status: 'ACTIVE' },
  ],
  recentTransactions: {
    shown: 3,
    totalInPeriod: 3,
    items: [
      { date: '2026-11-20', type: 'EXPENSE', description: 'Dinner', amount: '120000.00', category: 'Restaurants', paidBy: 'Ana' },
      { date: '2026-11-10', type: 'EXPENSE', description: 'Market', amount: '62345.50', category: 'Groceries', paidBy: 'Shared' },
      { date: '2026-11-01', type: 'INCOME', description: 'Salary', amount: '500000.00', category: 'Salary', paidBy: 'Bruno' },
    ],
  },
  ...over,
});
