import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Notification } from '@tandem/shared';
import { tokenStorage } from '@/lib/auth/token-storage';
import { budgetAlert, currentHousehold, goalAlert, sessionResponse, spendingAlert } from '@/test/fixtures';
import { jsonResponse, mockApi, renderRoute, requestBody, requestUrls } from '@/test/render';

const LIST = 'GET /api/notifications';
const COUNT = 'GET /api/notifications/unread-count';

/**
 * Real clock: faking Date stalls TanStack Query re-renders here. Day-boundary and relative-time
 * rules are covered with a fixed clock in notification-display.test.ts; the page only needs
 * "today" (a minute ago) and "earlier" (ten days ago).
 */
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const DAY = 24 * 60 * 60 * 1000;

const groceries90 = budgetAlert({ id: 'n1', createdAt: ago(30 * 1000) });
const total = spendingAlert({ id: 'n2', createdAt: ago(10 * DAY), isRead: true });
const dining100 = budgetAlert(
  { id: 'n3', title: 'Dining has reached its budget', createdAt: ago(12 * DAY) },
  { categoryId: 'c4', categoryName: 'Dining', threshold: 100, month: 10 },
);

function api(overrides: Parameters<typeof mockApi>[0] = {}, items: Notification[] = [groceries90, total, dining100]) {
  return mockApi({
    'POST /api/auth/refresh': () => jsonResponse(sessionResponse()),
    'GET /api/households/me': () => jsonResponse(currentHousehold()),
    [LIST]: () => jsonResponse({ items, nextCursor: null }),
    [COUNT]: () => jsonResponse({ count: 2 }),
    'GET /api/notifications/preferences': () => jsonResponse({ budgetAlerts: true, spendingIncreaseAlerts: true, goalAlerts: true }),
    'POST /api/notifications/read-all': () => jsonResponse({ updated: 2 }),
    'POST /api/notifications/n1/read': () => new Response(null, { status: 204 }),
    'POST /api/notifications/n3/read': () => new Response(null, { status: 204 }),
    ...overrides,
  });
}

describe('Notifications page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    tokenStorage.clear();
  });

  it('groups alerts by day, with unread state and tone tags', async () => {
    api();
    renderRoute('/notifications');
    expect(await screen.findByRole('heading', { level: 1, name: 'Notifications & Alerts' })).toBeInTheDocument();

    const today = await screen.findByRole('region', { name: /Today/ });
    const todayCard = within(today).getByRole('button', { name: /Groceries is at 90% of its budget/ });
    expect(todayCard).toHaveTextContent('Unread:');
    expect(todayCard).toHaveTextContent('Budget 90%');
    expect(todayCard).toHaveTextContent('Just now');
    // Rendered in the viewer's language from the stored values (P7-008).
    expect(todayCard).toHaveTextContent('ARS 90,000.00 of ARS 100,000.00 spent in November 2026 (90.00%).');

    expect(today).toHaveTextContent('1 alert');

    const earlier = screen.getByRole('region', { name: /Earlier/ });
    expect(earlier).toHaveTextContent('2 alerts');
    const totalCard = within(earlier).getByRole('button', { name: /Household spending is up/ });
    expect(totalCard).not.toHaveTextContent('Unread:');
    expect(totalCard).toHaveTextContent('Spending up');
    expect(within(earlier).getByRole('button', { name: /Dining has reached its budget/ })).toHaveTextContent('Budget reached');
  });

  it('filters on the server and keeps the chip in the URL', async () => {
    const fetchMock = api();
    const { router } = renderRoute('/notifications');
    await screen.findByRole('region', { name: /Today/ });
    expect(requestUrls(fetchMock, LIST).at(-1)!.searchParams.get('filter')).toBe('ALL');
    expect(requestUrls(fetchMock, LIST).at(-1)!.searchParams.get('limit')).toBe('20');

    await userEvent.click(screen.getByRole('button', { name: 'Spending' }));
    await waitFor(() => expect(requestUrls(fetchMock, LIST).at(-1)!.searchParams.get('filter')).toBe('SPENDING_INCREASE'));
    expect(router.state.location.search).toBe('?filter=SPENDING_INCREASE');
    expect(screen.getByRole('button', { name: 'Spending' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows an empty state that fits the filter', async () => {
    api({}, []);
    renderRoute('/notifications?filter=UNREAD');
    expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
  });

  it('says when a filter is empty because that alert type is turned off', async () => {
    api({ 'GET /api/notifications/preferences': () => jsonResponse({ budgetAlerts: false, spendingIncreaseAlerts: true, goalAlerts: true }) }, []);
    renderRoute('/notifications?filter=BUDGET_THRESHOLD');
    expect(await screen.findByText('Budget alerts are turned off')).toBeInTheDocument();
  });

  it('opening a budget alert marks it read and deep-links to that month of Categories & Budgets', async () => {
    const fetchMock = api({ 'GET /api/budgets/utilization': () => new Promise<Response>(() => {}), 'GET /api/categories': () => new Promise<Response>(() => {}) });
    const { router } = renderRoute('/notifications');
    await userEvent.click(await screen.findByRole('button', { name: /Dining has reached its budget/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/categories'));
    expect(router.state.location.search).toBe('?month=2026-10');
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([u, i]) => i?.method === 'POST' && String(u) === '/api/notifications/n3/read')).toBe(true),
    );
  });

  it('opening a read spending alert goes to Financial Progress without marking it again', async () => {
    const fetchMock = api({ 'GET /api/financial-progress': () => new Promise<Response>(() => {}) });
    const { router } = renderRoute('/notifications');
    await userEvent.click(await screen.findByRole('button', { name: /Household spending is up/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress'));
    expect(router.state.location.search).toBe('?month=2026-11');
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/read'))).toBe(false);
  });

  it('filters goal milestones with the Goals chip and opens Savings Goals', async () => {
    const goal = goalAlert({ id: 'n4', createdAt: ago(60 * 1000), isRead: true });
    const fetchMock = api({ 'GET /api/savings-goals': () => new Promise<Response>(() => {}) }, [goal]);
    const { router } = renderRoute('/notifications');
    await userEvent.click(await screen.findByRole('button', { name: 'Goals' }));
    await waitFor(() => expect(requestUrls(fetchMock, LIST).at(-1)!.searchParams.get('filter')).toBe('GOAL_MILESTONE'));

    const card = await screen.findByRole('button', { name: /Emergency fund is 50% funded/ });
    expect(card).toHaveTextContent('Goal 50%');
    await userEvent.click(card);
    await waitFor(() => expect(router.state.location.pathname).toBe('/goals'));
  });

  it('says when goal alerts are turned off', async () => {
    api({ 'GET /api/notifications/preferences': () => jsonResponse({ budgetAlerts: true, spendingIncreaseAlerts: true, goalAlerts: false }) }, []);
    renderRoute('/notifications?filter=GOAL_MILESTONE');
    expect(await screen.findByText('Goal milestone alerts are turned off')).toBeInTheDocument();
  });

  it('marks all as read and refreshes the badge', async () => {
    let count = 2;
    const fetchMock = api({
      [COUNT]: () => jsonResponse({ count }),
      'POST /api/notifications/read-all': () => {
        count = 0;
        return jsonResponse({ updated: 2 });
      },
    });
    renderRoute('/notifications');
    // Same count on the header bell and the sidebar item (PO #30).
    const bell = await within(await screen.findByRole('banner')).findByRole('link', { name: 'Notifications (2 unread)' });
    const navItem = within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Notifications (2 unread)' });
    await userEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(bell).toHaveAccessibleName('Notifications'));
    expect(navItem).toHaveAccessibleName('Notifications');
    expect(fetchMock.mock.calls.some(([u, i]) => i?.method === 'POST' && String(u) === '/api/notifications/read-all')).toBe(true);
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
  });

  it('loads the next page with the cursor', async () => {
    const older = budgetAlert({ id: 'n9', title: 'Pets is at 80% of its budget', createdAt: '2026-11-01T12:00:00.000Z' }, { threshold: 80, categoryName: 'Pets' });
    const fetchMock = api({
      [LIST]: () => {
        const cursor = requestUrls(fetchMock, LIST).at(-1)!.searchParams.get('cursor');
        return jsonResponse(cursor === 'next-1' ? { items: [older], nextCursor: null } : { items: [groceries90], nextCursor: 'next-1' });
      },
    });
    renderRoute('/notifications');
    await screen.findByRole('button', { name: /Groceries is at 90%/ });
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByRole('button', { name: /Pets is at 80% of its budget/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('shows an error state with retry', async () => {
    let fail = true;
    api({ [LIST]: () => (fail ? jsonResponse({ statusCode: 500, message: 'x' }, 500) : jsonResponse({ items: [groceries90], nextCursor: null })) });
    renderRoute('/notifications');
    expect(await screen.findByText("Couldn't load notifications")).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: /Groceries is at 90%/ })).toBeInTheDocument();
  });

  it('saves alert preferences from the dialog', async () => {
    const fetchMock = api({
      'PUT /api/notifications/preferences': (init) => jsonResponse(JSON.parse(String(init?.body))),
    });
    renderRoute('/notifications');
    await userEvent.click(await screen.findByRole('button', { name: 'Alert Preferences' }));
    const dialog = await screen.findByRole('dialog', { name: 'Alert Preferences' });
    const budgetSwitch = await within(dialog).findByRole('switch', { name: 'Budget alerts' });
    expect(budgetSwitch).toBeChecked();
    expect(within(dialog).getByRole('switch', { name: 'Spending increase alerts' })).toBeChecked();
    expect(within(dialog).getByRole('switch', { name: 'Goal milestone alerts' })).toBeChecked();

    await userEvent.click(budgetSwitch);
    await waitFor(() => expect(budgetSwitch).not.toBeChecked());
    expect(requestBody(fetchMock, 'PUT /api/notifications/preferences')).toEqual({ budgetAlerts: false, spendingIncreaseAlerts: true, goalAlerts: true });
    // Hiding a type changes my list and badge, so both refetch.
    await waitFor(() => expect(requestUrls(fetchMock, COUNT).length).toBeGreaterThan(1));
  });

  it('shows an inline error when saving preferences fails', async () => {
    api({ 'PUT /api/notifications/preferences': () => jsonResponse({ statusCode: 500, message: 'x' }, 500) });
    renderRoute('/notifications');
    await userEvent.click(await screen.findByRole('button', { name: 'Alert Preferences' }));
    const dialog = await screen.findByRole('dialog', { name: 'Alert Preferences' });
    const budgetSwitch = await within(dialog).findByRole('switch', { name: 'Budget alerts' });
    await userEvent.click(budgetSwitch);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent("Couldn't save your preferences.");
    expect(budgetSwitch).toBeChecked();
  });
});
