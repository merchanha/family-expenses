import type {
  AiMonthlySummary,
  AiStatus,
  AuthSessionResponse,
  BudgetUtilizationResponse,
  DashboardChartsResponse,
  FinancialProgressResponse,
  Envelope,
  Category,
  PeriodSummaryResponse,
  Transaction,
  CurrentHouseholdResponse,
  CurrentUserResponse,
  HouseholdMember,
  Notification,
  SavingsContribution,
  SavingsGoal,
  SavingsGoalListResponse,
} from '@tandem/shared';

const NOW = '2026-11-14T12:00:00.000Z';

/** Builders for API responses that satisfy the @tandem/shared schemas. */
export function currentUser(overrides: Partial<CurrentUserResponse> = {}): CurrentUserResponse {
  return {
    user: { id: 'u1', name: 'Alex Morgan', email: 'alex@example.com', locale: 'EN', createdAt: NOW },
    household: { id: 'h1', name: 'Alex & Maya', partnerSlot: 'PARTNER_1', role: 'OWNER' },
    ...overrides,
  };
}

export function sessionResponse(overrides: Partial<AuthSessionResponse> = {}): AuthSessionResponse {
  return { ...currentUser(), accessToken: 'access-1', expiresIn: 900, ...overrides };
}

export function member(overrides: Partial<HouseholdMember> = {}): HouseholdMember {
  return {
    id: 'm1',
    userId: 'u1',
    name: 'Alex Morgan',
    email: 'alex@example.com',
    role: 'OWNER',
    partnerSlot: 'PARTNER_1',
    displayName: null,
    displayColor: null,
    joinedAt: NOW,
    ...overrides,
  };
}

export function currentHousehold(overrides: Partial<CurrentHouseholdResponse> = {}): CurrentHouseholdResponse {
  return {
    household: {
      id: 'h1',
      name: 'Alex & Maya',
      defaultCurrency: 'ARS',
      timezone: 'America/Argentina/Buenos_Aires',
      defaultSplitPartner1Percent: 50,
      createdAt: NOW,
    },
    members: [
      member(),
      member({
        id: 'm2',
        userId: 'u2',
        name: 'Maya Lopez',
        email: 'maya@example.com',
        role: 'MEMBER',
        partnerSlot: 'PARTNER_2',
      }),
    ],
    invites: [],
    me: { userId: 'u1', partnerSlot: 'PARTNER_1', role: 'OWNER' },
    ...overrides,
  };
}

export function category(overrides: Partial<Category> = {}): Category {
  return {
    id: 'c1',
    name: 'Groceries & Food',
    description: null,
    icon: 'shopping_cart',
    color: '#0c9488',
    type: 'EXPENSE',
    isDefault: true,
    isActive: true,
    transactionCount: 0,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

export function transaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 't1',
    type: 'EXPENSE',
    description: 'Supermarket',
    amount: '1234.50',
    currency: 'ARS',
    transactionDate: '2026-11-14',
    paymentMethod: null,
    notes: null,
    category: { id: 'c1', name: 'Groceries & Food', icon: 'shopping_cart', color: '#0c9488', type: 'EXPENSE', isActive: true },
    createdBy: { userId: 'u1', name: 'Alex Morgan', partnerSlot: 'PARTNER_1', displayColor: null },
    paidBy: { userId: 'u2', name: 'Maya Lopez', partnerSlot: 'PARTNER_2', displayColor: null },
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

export function periodSummary(overrides: Partial<PeriodSummaryResponse> = {}): PeriodSummaryResponse {
  return {
    period: { from: '2026-11-01', to: '2026-11-30', year: 2026, month: 11 },
    partner: null,
    currency: 'ARS',
    income: '500000.00',
    expenses: '320000.50',
    netCashFlowBuffer: '179999.50',
    savingsRate: '36.00',
    savingsContributions: '50000.00',
    availableBalance: '129999.50',
    transactionCount: 12,
    ...overrides,
  };
}

export function envelope(overrides: Partial<Envelope> = {}): Envelope {
  return {
    category: { id: 'c1', name: 'Groceries & Food', icon: 'shopping_cart', color: '#0c9488', type: 'EXPENSE', isActive: true },
    budget: { id: 'b1', amount: '800.00', splitPartner1Percent: null },
    spent: '620.00',
    remaining: '180.00',
    utilization: '77.50',
    status: 'WITHIN',
    paidBy: { partner1: '310.00', partner2: '310.00', shared: '0.00' },
    ...overrides,
  };
}

export function budgetUtilization(overrides: Partial<BudgetUtilizationResponse> = {}): BudgetUtilizationResponse {
  return {
    period: { from: '2026-11-01', to: '2026-11-30', year: 2026, month: 11 },
    partner: null,
    currency: 'ARS',
    defaultSplitPartner1Percent: 50,
    summary: {
      monthlyAllocation: '800.00',
      consumed: '620.00',
      consumedPercent: '77.50',
      status: 'WITHIN',
      remaining: '180.00',
      budgetCount: 1,
    },
    items: [envelope()],
    ...overrides,
  };
}

export function dashboardCharts(overrides: Partial<DashboardChartsResponse> = {}): DashboardChartsResponse {
  return {
    period: { from: '2026-11-01', to: '2026-11-30', year: 2026, month: 11 },
    partner: null,
    currency: 'ARS',
    cashFlowTrajectory: [
      { date: '2026-11-01', cumulativeIncome: '500000.00', cumulativeExpenses: '20000.00' },
      { date: '2026-11-02', cumulativeIncome: '500000.00', cumulativeExpenses: '320000.50' },
    ],
    spendingByCategory: [
      {
        category: { id: 'c3', name: 'Rent & Housing', icon: 'home', color: '#4b41e1', type: 'EXPENSE', isActive: true },
        amount: '300000.00',
        sharePercent: '93.75',
      },
      {
        category: { id: 'c1', name: 'Groceries & Food', icon: 'shopping_cart', color: '#0c9488', type: 'EXPENSE', isActive: true },
        amount: '20000.50',
        sharePercent: '6.25',
      },
    ],
    totalExpenses: '320000.50',
    ...overrides,
  };
}

export function financialProgress(overrides: Partial<FinancialProgressResponse> = {}): FinancialProgressResponse {
  return {
    year: 2026,
    month: 11,
    window: 'MOM',
    partner: null,
    currency: 'ARS',
    current: { from: '2026-11-01', to: '2026-11-21' },
    previous: { from: '2026-10-01', to: '2026-10-21' },
    isPartial: true,
    kpis: {
      totalSpending: { current: '5120.00', previous: '5530.00', changeAmount: '-410.00', changePercent: '-7.41' },
      householdIncome: { current: '9450.00', previous: '8800.00', changeAmount: '650.00', changePercent: '7.39' },
      netCashFlowBuffer: { current: '4330.00', previous: '3270.00', changeAmount: '1060.00', changePercent: '32.42' },
      savingsRate: { current: '45.82', previous: '37.16', changePoints: '8.66' },
    },
    trend: [
      { year: 2026, month: 10, from: '2026-10-01', to: '2026-10-31', income: '8800.00', expenses: '6000.00', netCashFlowBuffer: '2800.00', isPartial: false },
      { year: 2026, month: 11, from: '2026-11-01', to: '2026-11-21', income: '9450.00', expenses: '5120.00', netCashFlowBuffer: '4330.00', isPartial: true },
    ],
    categories: [
      {
        category: { id: 'c1', name: 'Groceries', icon: 'shopping_cart', color: '#0c9488', type: 'EXPENSE', isActive: true },
        current: '620.00', previous: '525.00', varianceAmount: '95.00', variancePercent: '18.10',
      },
      {
        category: { id: 'c6', name: 'Recreation', icon: 'sell', color: '#ec4899', type: 'EXPENSE', isActive: true },
        current: '450.00', previous: '510.00', varianceAmount: '-60.00', variancePercent: '-11.76',
      },
      {
        category: { id: 'c7', name: 'Pets', icon: 'sell', color: '#8b5cf6', type: 'EXPENSE', isActive: false },
        current: '40.00', previous: '0.00', varianceAmount: '40.00', variancePercent: null,
      },
    ],
    ...overrides,
  };
}

type BudgetAlert = Extract<Notification, { type: 'BUDGET_THRESHOLD' }>;
type SpendingAlert = Extract<Notification, { type: 'SPENDING_INCREASE' }>;
type GoalAlert = Extract<Notification, { type: 'GOAL_MILESTONE' }>;

export function budgetAlert(overrides: Partial<BudgetAlert> = {}, metadata: Partial<BudgetAlert['metadata']> = {}): BudgetAlert {
  return {
    id: 'n1',
    type: 'BUDGET_THRESHOLD',
    title: 'Groceries is at 90% of its budget',
    description: '$ 90.000,00 of $ 100.000,00 spent in November 2026 (90,00%).',
    isRead: false,
    createdAt: NOW,
    ...overrides,
    metadata: {
      version: 1,
      currency: 'ARS',
      categoryId: 'c1',
      categoryName: 'Groceries',
      year: 2026,
      month: 11,
      threshold: 90,
      utilization: '90.00',
      spent: '90000.00',
      budget: '100000.00',
      ...metadata,
    },
  };
}

export function spendingAlert(overrides: Partial<SpendingAlert> = {}, metadata: Partial<SpendingAlert['metadata']> = {}): SpendingAlert {
  return {
    id: 'n2',
    type: 'SPENDING_INCREASE',
    title: 'Household spending is up 30,00% vs last month',
    description: '$ 260.000,00 on Nov 1–14 vs $ 200.000,00 on Oct 1–14.',
    isRead: false,
    createdAt: NOW,
    ...overrides,
    metadata: {
      version: 1,
      currency: 'ARS',
      scope: 'TOTAL',
      categoryId: null,
      categoryName: null,
      year: 2026,
      month: 11,
      current: '260000.00',
      previous: '200000.00',
      variancePercent: '30.00',
      currentFrom: '2026-11-01',
      currentTo: '2026-11-14',
      previousFrom: '2026-10-01',
      previousTo: '2026-10-14',
      ...metadata,
    },
  };
}

export function goalAlert(overrides: Partial<GoalAlert> = {}, metadata: Partial<GoalAlert['metadata']> = {}): GoalAlert {
  return {
    id: 'n4',
    type: 'GOAL_MILESTONE',
    title: 'Emergency fund is 50% funded',
    description: '$ 500.000,00 of $ 1.000.000,00 saved (50,00%).',
    isRead: false,
    createdAt: NOW,
    ...overrides,
    metadata: {
      version: 1,
      currency: 'ARS',
      goalId: 'g1',
      goalName: 'Emergency fund',
      milestone: 50,
      progressPercent: '50.00',
      currentAmount: '500000.00',
      targetAmount: '1000000.00',
      ...metadata,
    },
  };
}

export function savingsGoal(overrides: Partial<SavingsGoal> = {}): SavingsGoal {
  return {
    id: 'g1',
    name: 'Emergency fund',
    description: 'Six months of expenses',
    targetAmount: '1000000.00',
    currentAmount: '375000.00',
    remainingAmount: '625000.00',
    progressPercent: '37.50',
    status: 'ACTIVE',
    currency: 'ARS',
    targetDate: '2027-07-31',
    splitPartner1Percent: null,
    contributedByPartner: { PARTNER_1: '250000.00', PARTNER_2: '125000.00' },
    contributionCount: 3,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

export function savingsGoalList(items: SavingsGoal[] = [savingsGoal()], summary: Partial<SavingsGoalListResponse['summary']> = {}): SavingsGoalListResponse {
  return {
    items,
    summary: { totalSaved: '375000.00', totalTarget: '1000000.00', progressPercent: '37.50', ...summary },
  };
}

export function contribution(overrides: Partial<SavingsContribution> = {}): SavingsContribution {
  return {
    id: 'sc1',
    amount: '125000.00',
    contributionDate: '2026-11-10',
    notes: 'November bonus',
    contributor: { id: 'u1', displayName: 'Alex Morgan', partnerSlot: 'PARTNER_1' },
    createdAt: NOW,
    ...overrides,
  };
}

export function aiStatus(overrides: Partial<AiStatus> = {}): AiStatus {
  return {
    enabled: true,
    available: true,
    usage: {
      questionsUsed: 2,
      questionsLimit: 20,
      summariesUsed: 1,
      summariesLimit: 3,
      resetsAt: '2026-11-30T03:00:00.000Z',
    },
    ...overrides,
  };
}

export function aiMonthlySummary(overrides: Partial<AiMonthlySummary> = {}): AiMonthlySummary {
  return {
    year: 2026,
    month: 11,
    narrative: 'You earned $ 500.000,00 and spent $ 320.000,50 in November.',
    highlights: [
      { kind: 'SPENDING', text: 'Supermarket is your top category.' },
      { kind: 'BUDGET', text: 'Dining is at 92% of its budget.' },
    ],
    suggestions: [
      { kind: 'BUDGET_ADJUSTMENT', title: 'Review the Dining budget', rationale: 'Dining is at 92% with a week left. You could consider a lower pace.' },
    ],
    generatedAt: '2026-11-29T12:00:00.000Z',
    ...overrides,
  };
}
