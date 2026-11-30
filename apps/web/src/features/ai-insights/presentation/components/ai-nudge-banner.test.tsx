import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tokenStorage } from '@/lib/auth/token-storage';
import { currentMonth, toMonthParam } from '@/lib/month';
import {
  aiMonthlySummary,
  aiStatus,
  budgetUtilization,
  currentHousehold,
  dashboardCharts,
  periodSummary,
  sessionResponse,
  transaction,
} from '@/test/fixtures';
import { jsonResponse, mockApi, renderRoute, requestUrls } from '@/test/render';

const SUMMARY = 'GET /api/ai/monthly-summary';

function api(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    'POST /api/auth/refresh': () => jsonResponse(sessionResponse()),
    'GET /api/households/me': () => jsonResponse(currentHousehold()),
    'GET /api/summaries/period': () => jsonResponse(periodSummary()),
    'GET /api/transactions': () => jsonResponse({ items: [transaction()], nextCursor: null }),
    'GET /api/summaries/charts': () => jsonResponse(dashboardCharts()),
    'GET /api/budgets/utilization': () => jsonResponse(budgetUtilization()),
    'GET /api/notifications/unread-count': () => jsonResponse({ count: 0 }),
    'GET /api/ai/status': () => jsonResponse(aiStatus()),
    [SUMMARY]: () => jsonResponse({ summary: aiMonthlySummary() }),
    ...overrides,
  });
}

const banner = () => screen.queryByRole('complementary', { name: 'Tandem AI Co-Pilot' });

describe('Dashboard AI nudge', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    tokenStorage.clear();
    window.localStorage.clear();
  });

  it('shows the cached summary’s budget highlight with a link, and no action button', async () => {
    const fetchMock = api();
    renderRoute('/dashboard');
    const nudge = await screen.findByRole('complementary', { name: 'Tandem AI Co-Pilot' });
    expect(nudge).toHaveTextContent('Dining is at 92% of its budget.');
    expect(within(nudge).getByRole('link', { name: 'View insights' })).toHaveAttribute('href', '/insights');
    expect(within(nudge).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Dismiss Co-pilot suggestion']);
    // Reads the cache only: the dashboard never generates (PO #54).
    expect(requestUrls(fetchMock, 'POST /api/ai/monthly-summary')).toHaveLength(0);
  });

  it('dismiss hides it for this user and month, and remembers it', async () => {
    api();
    const first = renderRoute('/dashboard');
    await userEvent.click(await screen.findByRole('button', { name: 'Dismiss Co-pilot suggestion' }));
    expect(banner()).not.toBeInTheDocument();
    expect(window.localStorage.getItem(`tandem:ai-nudge-dismissed:u1:${toMonthParam(currentMonth())}`)).toBe('1');
    first.unmount();

    renderRoute('/dashboard');
    expect(await screen.findByRole('region', { name: 'Total income' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Supermarket')).toBeInTheDocument());
    expect(banner()).not.toBeInTheDocument();
  });

  it('is hidden with no cached summary, when unavailable, when the flag is off, or on error', async () => {
    const cases: Array<Parameters<typeof mockApi>[0]> = [
      { [SUMMARY]: () => jsonResponse({ summary: null }) },
      { 'GET /api/ai/status': () => jsonResponse(aiStatus({ available: false })) },
      { 'GET /api/ai/status': () => jsonResponse({ enabled: false, available: false, usage: null }) },
      { [SUMMARY]: () => jsonResponse({ statusCode: 500, message: 'boom' }, 500) },
    ];
    for (const overrides of cases) {
      const fetchMock = api(overrides);
      const view = renderRoute('/dashboard');
      expect(await screen.findByRole('region', { name: 'Total income' })).toBeInTheDocument();
      await waitFor(() => expect(requestUrls(fetchMock, 'GET /api/ai/status').length).toBeGreaterThan(0));
      await new Promise((r) => setTimeout(r, 50));
      expect(banner()).not.toBeInTheDocument();
      expect(screen.queryByText(/boom/)).not.toBeInTheDocument();
      view.unmount();
      vi.unstubAllGlobals();
    }
  });
});
