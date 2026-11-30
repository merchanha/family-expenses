import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SavingsGoal } from '@tandem/shared';
import { tokenStorage } from '@/lib/auth/token-storage';
import { todayIso } from '@/lib/month';
import { contribution, currentHousehold, savingsGoal, savingsGoalList, sessionResponse } from '@/test/fixtures';
import { jsonResponse, mockApi, renderRoute, requestBody, requestUrls } from '@/test/render';

const LIST = 'GET /api/savings-goals';
const flat = (el: HTMLElement) => el.textContent?.replace(/\s/g, ' ');

function api(overrides: Parameters<typeof mockApi>[0] = {}, items: SavingsGoal[] = [savingsGoal()]) {
  return mockApi({
    'POST /api/auth/refresh': () => jsonResponse(sessionResponse()),
    'GET /api/households/me': () => jsonResponse(currentHousehold()),
    'GET /api/notifications/unread-count': () => jsonResponse({ count: 0 }),
    [LIST]: () => jsonResponse(savingsGoalList(items)),
    ...overrides,
  });
}

const created = (fetchMock: ReturnType<typeof mockApi>, key: string) =>
  fetchMock.mock.calls.filter(([u, i]) => `${(i?.method ?? 'GET').toUpperCase()} ${String(u).split('?')[0]}` === key).length;

async function openMenu(goalName: string) {
  const card = await screen.findByRole('article', { name: goalName });
  await userEvent.click(within(card).getByRole('button', { name: `More actions for ${goalName}` }));
  return screen.findByRole('menu');
}

describe('SavingsGoalsPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    tokenStorage.clear();
  });

  it('renders goal cards and the summary strip from API values only', async () => {
    api({}, [savingsGoal({ splitPartner1Percent: 60 })]);
    renderRoute('/goals');
    const card = await screen.findByRole('article', { name: 'Emergency fund' });
    expect(flat(card)).toContain('ARS 375,000.00');
    expect(flat(card)).toContain('of ARS 1,000,000.00');
    expect(card).toHaveTextContent('37.50%');
    expect(flat(card)).toMatch(/Remaining to save\s*ARS 625,000\.00/);
    // Actual per-partner amounts with member names, and the planned split label (#41).
    expect(flat(card)).toMatch(/Alex Morgan\s*ARS 250,000\.00/);
    expect(flat(card)).toMatch(/Maya Lopez\s*ARS 125,000\.00/);
    expect(card).toHaveTextContent('Split 60/40');
    expect(within(card).getByRole('progressbar', { name: 'Emergency fund progress' })).toHaveAttribute('aria-valuetext', '37.50% saved');

    expect(flat(screen.getByRole('region', { name: 'Total saved in goals' }))).toContain('ARS 375,000.00');
    expect(flat(screen.getByRole('region', { name: 'Total target' }))).toContain('ARS 1,000,000.00');
    expect(screen.getByRole('region', { name: 'Overall progress' })).toHaveTextContent('37.50%');
  });

  it('shows the real % above 100 with a capped bar, and sections Completed and collapsed Archived', async () => {
    api({}, [
      savingsGoal(),
      savingsGoal({ id: 'g2', name: 'New sofa', status: 'COMPLETED', progressPercent: '112.50', remainingAmount: '0.00', targetDate: '2020-01-01' }),
      savingsGoal({ id: 'g3', name: 'Old trip', status: 'ARCHIVED' }),
    ]);
    renderRoute('/goals');
    const completed = await screen.findByRole('region', { name: /Completed/ });
    const sofa = within(completed).getByRole('article', { name: 'New sofa' });
    expect(sofa).toHaveTextContent('112.50%');
    expect(sofa).toHaveTextContent('Completed');
    expect(within(sofa).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    // A completed goal never says its date passed.
    expect(sofa).not.toHaveTextContent('Target date passed');

    expect(screen.queryByRole('article', { name: 'Old trip' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show archived (1)' }));
    const archived = screen.getByRole('article', { name: 'Old trip' });
    expect(archived).toHaveTextContent('Archived');
    expect(within(archived).queryByRole('button', { name: 'Add contribution' })).not.toBeInTheDocument();
  });

  it('flags a past target date on an active goal', async () => {
    api({}, [savingsGoal({ targetDate: '2020-01-01' })]);
    renderRoute('/goals');
    expect(await screen.findByText('Target date passed')).toBeInTheDocument();
  });

  it('shows an empty state with Create', async () => {
    api({ [LIST]: () => jsonResponse(savingsGoalList([], { totalSaved: '0.00', totalTarget: '0.00', progressPercent: null })) });
    renderRoute('/goals');
    expect(await screen.findByText('No savings goals yet')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create New Goal' }).length).toBeGreaterThan(0);
  });

  it('shows an error state with retry', async () => {
    let fail = true;
    api({ [LIST]: () => (fail ? jsonResponse({ statusCode: 500, message: 'x' }, 500) : jsonResponse(savingsGoalList())) });
    renderRoute('/goals');
    expect(await screen.findByText("Couldn't load savings goals")).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('article', { name: 'Emergency fund' })).toBeInTheDocument();
  });

  it('creates a goal: presets fill the name, validation runs, and the body has only stored fields', async () => {
    const fetchMock = api({ 'POST /api/savings-goals': () => jsonResponse(savingsGoal({ id: 'g9', name: 'Vacation' }), 201) }, []);
    renderRoute('/goals');
    await userEvent.click((await screen.findAllByRole('button', { name: 'Create New Goal' }))[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Create New Savings Goal' });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Create goal' }));
    expect(await within(dialog).findByText('Name is required')).toBeInTheDocument();
    expect(within(dialog).getByText('Target amount is required')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Vacation' }));
    expect(within(dialog).getByLabelText('Goal name')).toHaveValue('Vacation');
    await userEvent.type(within(dialog).getByLabelText('Target amount (ARS)'), '1,500,000.50');
    await userEvent.click(within(dialog).getByRole('button', { name: '1 year' }));
    expect(within(dialog).getByLabelText('Target date')).not.toHaveValue('');
    await userEvent.click(within(dialog).getByLabelText('Custom %'));
    await userEvent.type(within(dialog).getByLabelText('Partner 1 share (%)'), '60');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create goal' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const body = requestBody(fetchMock, 'POST /api/savings-goals') as Record<string, unknown>;
    expect(body).toMatchObject({ name: 'Vacation', targetAmount: '1500000.50', description: null, splitPartner1Percent: 60 });
    expect(body.targetDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.keys(body).sort()).toEqual(['description', 'name', 'splitPartner1Percent', 'targetAmount', 'targetDate']);
    // The list refetches; the web never adds the new goal locally.
    await waitFor(() => expect(created(fetchMock, LIST)).toBeGreaterThan(1));
  });

  it('edits a goal with the same form', async () => {
    const fetchMock = api({ 'PATCH /api/savings-goals/g1': (init) => jsonResponse(savingsGoal(JSON.parse(String(init?.body)))) });
    renderRoute('/goals');
    const menu = await openMenu('Emergency fund');
    await userEvent.click(within(menu).getByRole('menuitem', { name: /Edit goal/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit goal' });
    expect(within(dialog).getByLabelText('Target amount (ARS)')).toHaveValue('1000000.00');
    const name = within(dialog).getByLabelText('Goal name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Rainy day');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(requestBody(fetchMock, 'PATCH /api/savings-goals/g1')).toMatchObject({ name: 'Rainy day', targetAmount: '1000000.00', splitPartner1Percent: null });
  });

  it('adds a contribution (default today and me), then refreshes goals, summary and notifications', async () => {
    const fetchMock = api({ 'POST /api/savings-goals/g1/contributions': () => jsonResponse(savingsGoal({ currentAmount: '425000.00' }), 201) });
    const { queryClient } = renderRoute('/goals');
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const card = await screen.findByRole('article', { name: 'Emergency fund' });
    await userEvent.click(within(card).getByRole('button', { name: 'Add contribution' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add contribution' });
    expect(within(dialog).getByLabelText('Date')).toHaveValue(todayIso('America/Argentina/Buenos_Aires'));
    expect(within(dialog).getByRole('radio', { name: 'Alex Morgan (you)' })).toBeChecked();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Add contribution' }));
    expect(await within(dialog).findByText('Amount is required')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText('Amount (ARS)'), '50,000');
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Maya Lopez' }));
    await userEvent.type(within(dialog).getByLabelText('Notes (optional)'), 'Bonus');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add contribution' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(requestBody(fetchMock, 'POST /api/savings-goals/g1/contributions')).toEqual({
      amount: '50000',
      contributionDate: todayIso('America/Argentina/Buenos_Aires'),
      contributorId: 'u2',
      notes: 'Bonus',
    });
    const roots = invalidate.mock.calls.map(([f]) => (f?.queryKey as unknown[] | undefined)?.[0]);
    expect(roots).toEqual(expect.arrayContaining(['savings', 'summaries', 'notifications']));
  });

  it('rejects a future contribution date in the form and maps the API 422', async () => {
    api({
      'POST /api/savings-goals/g1/contributions': () =>
        jsonResponse({ statusCode: 422, message: 'Future', error: 'CONTRIBUTION_DATE_IN_FUTURE' }, 422),
    });
    renderRoute('/goals');
    const card = await screen.findByRole('article', { name: 'Emergency fund' });
    await userEvent.click(within(card).getByRole('button', { name: 'Add contribution' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add contribution' });
    await userEvent.type(within(dialog).getByLabelText('Amount (ARS)'), '100');
    const date = within(dialog).getByLabelText('Date');
    await userEvent.clear(date);
    await userEvent.type(date, '2999-01-01');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add contribution' }));
    expect(await within(dialog).findByText("The date can't be in the future")).toBeInTheDocument();
  });

  it('lists contributions, edits one and deletes one after confirming', async () => {
    const items = [contribution(), contribution({ id: 'sc2', amount: '250000.00', contributionDate: '2026-10-01', notes: null, contributor: { id: 'u2', displayName: 'Maya Lopez', partnerSlot: 'PARTNER_2' } })];
    const fetchMock = api({
      'GET /api/savings-goals/g1/contributions': () => jsonResponse({ items }),
      'PATCH /api/savings-goals/g1/contributions/sc1': () => jsonResponse(savingsGoal()),
      'DELETE /api/savings-goals/g1/contributions/sc2': () => jsonResponse(savingsGoal()),
    });
    renderRoute('/goals');
    const menu = await openMenu('Emergency fund');
    await userEvent.click(within(menu).getByRole('menuitem', { name: /Contributions/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Contributions: Emergency fund' });
    const list = await within(sheet).findByRole('list', { name: 'Contributions' });
    const rows = within(list).getAllByRole('listitem');
    expect(flat(rows[0]!)).toMatch(/ARS 125,000\.00.*11\/10\/2026.*Alex Morgan/);
    expect(rows[0]).toHaveTextContent('November bonus');
    expect(flat(rows[1]!)).toMatch(/ARS 250,000\.00.*10\/01\/2026.*Maya Lopez/);

    await userEvent.click(within(rows[0]!).getByRole('button', { name: 'Edit contribution of 11/10/2026' }));
    const edit = await screen.findByRole('dialog', { name: 'Edit contribution' });
    const amount = within(edit).getByLabelText('Amount (ARS)');
    expect(amount).toHaveValue('125000.00');
    await userEvent.clear(amount);
    await userEvent.type(amount, '130000');
    await userEvent.click(within(edit).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit contribution' })).not.toBeInTheDocument());
    expect(requestBody(fetchMock, 'PATCH /api/savings-goals/g1/contributions/sc1')).toEqual({
      amount: '130000',
      contributionDate: '2026-11-10',
      contributorId: 'u1',
      notes: 'November bonus',
    });

    await userEvent.click(within(rows[1]!).getByRole('button', { name: 'Delete contribution of 10/01/2026' }));
    const confirm = within(rows[1]!).getByRole('group', { name: 'Confirm delete' });
    expect(created(fetchMock, 'DELETE /api/savings-goals/g1/contributions/sc2')).toBe(0);
    await userEvent.click(within(confirm).getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(created(fetchMock, 'DELETE /api/savings-goals/g1/contributions/sc2')).toBe(1));
  });

  it('keeps archived goals read-only in the history', async () => {
    api(
      { 'GET /api/savings-goals/g3/contributions': () => jsonResponse({ items: [contribution()] }) },
      [savingsGoal({ id: 'g3', name: 'Old trip', status: 'ARCHIVED' })],
    );
    renderRoute('/goals');
    await userEvent.click(await screen.findByRole('button', { name: 'Show archived (1)' }));
    const menu = await openMenu('Old trip');
    expect(within(menu).getByRole('menuitem', { name: /Unarchive/ })).toBeInTheDocument();
    await userEvent.click(within(menu).getByRole('menuitem', { name: /Contributions/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Contributions: Old trip' });
    await within(sheet).findByRole('list', { name: 'Contributions' });
    expect(within(sheet).queryByRole('button', { name: /Edit contribution|Delete contribution|Add contribution/ })).not.toBeInTheDocument();
  });

  it('archives a goal and refetches the list', async () => {
    const fetchMock = api({ 'POST /api/savings-goals/g1/archive': () => jsonResponse(savingsGoal({ status: 'ARCHIVED' })) });
    renderRoute('/goals');
    const menu = await openMenu('Emergency fund');
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Archive' }));
    await waitFor(() => expect(created(fetchMock, 'POST /api/savings-goals/g1/archive')).toBe(1));
    await waitFor(() => expect(requestUrls(fetchMock, LIST).length).toBeGreaterThan(1));
  });

  it('only deletes goals without contributions, after confirming', async () => {
    const fetchMock = api({ 'DELETE /api/savings-goals/g2': () => new Response(null, { status: 204 }) }, [
      savingsGoal(),
      savingsGoal({ id: 'g2', name: 'Bike', contributionCount: 0, currentAmount: '0.00', progressPercent: '0.00' }),
    ]);
    renderRoute('/goals');
    let menu = await openMenu('Emergency fund');
    const disabled = within(menu).getByRole('menuitem', { name: /Delete/ });
    expect(disabled).toHaveAttribute('data-disabled');
    expect(disabled).toHaveTextContent('Archive instead');
    await userEvent.keyboard('{Escape}');

    menu = await openMenu('Bike');
    await userEvent.click(within(menu).getByRole('menuitem', { name: /Delete/ }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete “Bike”?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete goal' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(created(fetchMock, 'DELETE /api/savings-goals/g2')).toBe(1);
  });

  it('explains a 409 when the goal gained contributions meanwhile', async () => {
    api(
      { 'DELETE /api/savings-goals/g2': () => jsonResponse({ statusCode: 409, message: 'Has contributions', error: 'SAVINGS_GOAL_HAS_CONTRIBUTIONS' }, 409) },
      [savingsGoal({ id: 'g2', name: 'Bike', contributionCount: 0 })],
    );
    renderRoute('/goals');
    const menu = await openMenu('Bike');
    await userEvent.click(within(menu).getByRole('menuitem', { name: /Delete/ }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete “Bike”?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete goal' }));
    expect(await within(confirm).findByRole('alert')).toHaveTextContent('Archive it instead.');
  });

  it('never shows vault, APY or automation copy (#43)', async () => {
    api({}, [savingsGoal()]);
    renderRoute('/goals');
    await screen.findByRole('article', { name: 'Emergency fund' });
    await userEvent.click(screen.getByRole('button', { name: 'Create New Goal' }));
    await screen.findByRole('dialog');
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/vault|APY|interest|autopilot|auto-save|round-up|sweep|deposit|on track|\/mo\b/i);
  });
});
