import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tokenStorage } from '@/lib/auth/token-storage';
import { currentMonth } from '@/lib/month';
import { aiMonthlySummary, aiStatus, currentHousehold, sessionResponse } from '@/test/fixtures';
import { jsonResponse, mockApi, renderRoute, requestBody, requestUrls } from '@/test/render';

const STATUS = 'GET /api/ai/status';
const SUMMARY = 'GET /api/ai/monthly-summary';
const GENERATE = 'POST /api/ai/monthly-summary';
const ASK = 'POST /api/ai/questions';

function api(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    'POST /api/auth/refresh': () => jsonResponse(sessionResponse()),
    'GET /api/households/me': () => jsonResponse(currentHousehold()),
    'GET /api/notifications/unread-count': () => jsonResponse({ count: 0 }),
    [STATUS]: () => jsonResponse(aiStatus()),
    [SUMMARY]: () => jsonResponse({ summary: null }),
    ...overrides,
  });
}

/** Labels of buttons that would act on the person's money — none may exist (PO #50, #53). */
const ACTION_WORDS = /apply|accept|adjust|auto|move|transfer|rebalance|one-click|simulate|adopt/i;

function expectNoActionButtons() {
  for (const button of screen.queryAllByRole('button')) {
    expect(button).not.toHaveAccessibleName(ACTION_WORDS);
  }
}

describe('AI Insights page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    tokenStorage.clear();
  });

  it('flag off: hides the nav item and redirects /insights to the dashboard without calling AI routes', async () => {
    const fetchMock = api({
      [STATUS]: () => jsonResponse({ enabled: false, available: false, usage: null }),
      'GET /api/summaries/period': () => new Promise<Response>(() => {}),
      'GET /api/summaries/charts': () => new Promise<Response>(() => {}),
      'GET /api/budgets/utilization': () => new Promise<Response>(() => {}),
      'GET /api/transactions': () => new Promise<Response>(() => {}),
    });
    const { router } = renderRoute('/insights');
    await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard'));
    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0]!;
    expect(within(nav).getByRole('link', { name: /Dashboard/ })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: /AI Insights/ })).not.toBeInTheDocument();
    expect(requestUrls(fetchMock, SUMMARY)).toHaveLength(0);
    expect(screen.queryByRole('complementary', { name: 'Tandem AI Co-Pilot' })).not.toBeInTheDocument();
  });

  it('shows the nav item, empty summary state, disclaimer and allowance when on', async () => {
    const fetchMock = api();
    renderRoute('/insights');
    expect(await screen.findByRole('heading', { level: 2, name: 'AI Insights' })).toBeInTheDocument();
    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0]!;
    expect(within(nav).getByRole('link', { name: /AI Insights/ })).toBeInTheDocument();
    expect(await screen.findByText(/No summary for .* yet/)).toBeInTheDocument();
    expect(screen.getAllByText(/isn't financial advice and never changes anything — you decide/).length).toBeGreaterThan(0);
    expect(screen.getByText('2 of 3 summaries left today')).toBeInTheDocument();
    expect(screen.getByText('18 questions left today')).toBeInTheDocument();
    const now = currentMonth();
    const url = requestUrls(fetchMock, SUMMARY)[0]!;
    expect(url.searchParams.get('year')).toBe(String(now.year));
    expect(url.searchParams.get('month')).toBe(String(now.month));
    expectNoActionButtons();
  });

  it('future month: Generate is disabled and the empty state does not invite generating (FOR-142)', async () => {
    api();
    const now = currentMonth();
    const next = now.month === 12 ? { year: now.year + 1, month: 1 } : { year: now.year, month: now.month + 1 };
    renderRoute(`/insights?month=${next.year}-${String(next.month).padStart(2, '0')}`);
    expect(await screen.findByText(/No summary for .* yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate summary' })).toBeDisabled();
    expect(screen.getByText('Summaries are available for the current month and earlier.')).toBeInTheDocument();
    expect(screen.queryByText(/Generate one when you're ready/)).not.toBeInTheDocument();
  });

  it('generates a summary on demand and shows highlights and suggestions with navigation links only', async () => {
    const now = currentMonth();
    const fetchMock = api({ [GENERATE]: () => jsonResponse({ summary: aiMonthlySummary({ year: now.year, month: now.month, generatedAt: new Date().toISOString() }) }) });
    renderRoute('/insights');
    await userEvent.click(await screen.findByRole('button', { name: 'Generate summary' }));

    expect(await screen.findByText('You earned $ 500.000,00 and spent $ 320.000,50 in November.')).toBeInTheDocument();
    expect(requestBody(fetchMock, GENERATE)).toEqual({ year: now.year, month: now.month });
    expect(within(screen.getByRole('list', { name: 'Highlights' })).getAllByRole('listitem')).toHaveLength(2);
    const suggestion = within(screen.getByRole('list', { name: 'Suggestions' })).getByRole('listitem');
    expect(suggestion).toHaveTextContent('Review the Dining budget');
    expect(within(suggestion).getByRole('link', { name: 'View budgets' })).toHaveAttribute('href', '/categories');
    expect(within(suggestion).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Regenerate' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: / summary$/ })).toHaveTextContent('Generated just now');
    expectNoActionButtons();
  });

  it('renders model text as plain text, never as HTML', async () => {
    api({
      [SUMMARY]: () =>
        jsonResponse({
          summary: aiMonthlySummary({
            narrative: 'Spent <img src=x onerror="alert(1)"> on <b>Dining</b>',
            highlights: [{ kind: 'SPENDING', text: '<script>alert(1)</script>' }],
          }),
        }),
    });
    const { container } = renderRoute('/insights');
    expect(await screen.findByText(/Spent <img src=x onerror="alert\(1\)"> on <b>Dining<\/b>/)).toBeInTheDocument();
    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument();
    expect(container.querySelector('main img, main b, main script')).toBeNull();
  });

  it('chat: sends the question with the month, shows the answer, then sends history on the next turn', async () => {
    const now = currentMonth();
    let n = 0;
    const fetchMock = api({
      [ASK]: () => jsonResponse({ answer: n++ === 0 ? 'You spent $ 85.000,00 on Food.' : 'Dining increased the most.', refused: false }),
    });
    renderRoute('/insights');
    const input = await screen.findByLabelText('Ask Tandem Co-pilot');
    await userEvent.type(input, 'How much on food?');
    expect(screen.getByText('17/500')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send question' }));

    const log = screen.getByRole('log', { name: 'Conversation' });
    expect(await within(log).findByText('You spent $ 85.000,00 on Food.')).toBeInTheDocument();
    expect(within(log).getByText('How much on food?')).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(requestBody(fetchMock, ASK)).toEqual({ question: 'How much on food?', year: now.year, month: now.month });

    // Starter chips are gone once a conversation exists; the second turn carries the first as history.
    expect(screen.queryByRole('group', { name: 'Suggested questions' })).not.toBeInTheDocument();
    await userEvent.type(input, 'And the biggest increase?{Enter}');
    expect(await within(log).findByText('Dining increased the most.')).toBeInTheDocument();
    expect(requestBody(fetchMock, ASK, 1)).toEqual({
      question: 'And the biggest increase?',
      year: now.year,
      month: now.month,
      history: [
        { role: 'user', content: 'How much on food?' },
        { role: 'assistant', content: 'You spent $ 85.000,00 on Food.' },
      ],
    });
    // Usage refreshes after each question.
    expect(requestUrls(fetchMock, STATUS).length).toBeGreaterThan(1);

    await userEvent.click(screen.getByRole('button', { name: 'Clear chat' }));
    expect(within(log).queryByText('Dining increased the most.')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Suggested questions' })).toBeInTheDocument();
  });

  it('chat: a starter chip asks right away; a refusal shows as a neutral Co-pilot message', async () => {
    const fetchMock = api({ [ASK]: () => jsonResponse({ answer: 'I can only help with your recorded finances.', refused: true }) });
    renderRoute('/insights');
    await userEvent.click(await screen.findByRole('button', { name: 'Which category increased the most?' }));
    const log = screen.getByRole('log', { name: 'Conversation' });
    expect(await within(log).findByText('I can only help with your recorded finances.')).toBeInTheDocument();
    expect(within(log).getByText(/couldn’t answer that/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect((requestBody(fetchMock, ASK) as { question: string }).question).toBe('Which category increased the most?');
  });

  it('chat: an answer containing HTML is shown literally, never parsed', async () => {
    api({ [ASK]: () => jsonResponse({ answer: '<b>x</b><script>alert(1)</script>', refused: false }) });
    const { container } = renderRoute('/insights');
    await userEvent.type(await screen.findByLabelText('Ask Tandem Co-pilot'), '[[html]]{Enter}');
    expect(await screen.findByText('<b>x</b><script>alert(1)</script>')).toBeInTheDocument();
    expect(container.querySelector('main b, main script')).toBeNull();
  });

  it('chat: the daily cap (429) shows the friendly message and keeps the question to retry later', async () => {
    api({
      [ASK]: () =>
        jsonResponse(
          { statusCode: 429, message: 'Daily Co-pilot limit reached. It resets at midnight.', error: 'AI_LIMIT_REACHED', resetsAt: '2026-11-30T03:00:00.000Z' },
          429,
        ),
    });
    renderRoute('/insights');
    const input = await screen.findByLabelText('Ask Tandem Co-pilot');
    await userEvent.type(input, 'Where can we save?{Enter}');
    // 03:00 UTC is midnight in Buenos Aires (household timezone).
    expect(await screen.findByRole('alert')).toHaveTextContent('Daily Co-pilot limit reached. Resets at 12:00 AM.');
    expect(input).toHaveValue('Where can we save?');
    expect(within(screen.getByRole('log', { name: 'Conversation' })).queryByText('Where can we save?')).not.toBeInTheDocument();
  });

  it('disables asking and generating when today’s allowance is used up', async () => {
    api({
      [STATUS]: () =>
        jsonResponse(aiStatus({ usage: { questionsUsed: 20, questionsLimit: 20, summariesUsed: 3, summariesLimit: 3, resetsAt: '2026-11-30T03:00:00.000Z' } })),
    });
    renderRoute('/insights');
    expect(await screen.findByLabelText('Ask Tandem Co-pilot')).toBeDisabled();
    expect(await screen.findByRole('button', { name: 'Generate summary' })).toBeDisabled();
    expect(screen.getAllByText('Daily Co-pilot limit reached. Resets at 12:00 AM.')).toHaveLength(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('No questions left today')).toBeInTheDocument();
    for (const chip of within(screen.getByRole('group', { name: 'Suggested questions' })).getAllByRole('button')) expect(chip).toBeDisabled();
  });

  it('provider unavailable: says so, keeps a cached summary readable and disables AI actions', async () => {
    api({
      [STATUS]: () => jsonResponse(aiStatus({ available: false })),
      [SUMMARY]: () => jsonResponse({ summary: aiMonthlySummary() }),
    });
    renderRoute('/insights');
    expect(await screen.findByRole('alert')).toHaveTextContent("Tandem Co-pilot isn't available right now.");
    expect(await screen.findByText('You earned $ 500.000,00 and spent $ 320.000,50 in November.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Regenerate' })).toBeDisabled();
    expect(screen.getByLabelText('Ask Tandem Co-pilot')).toBeDisabled();
  });

  it('a provider outage while generating (503) shows the unavailable copy inline', async () => {
    api({ [GENERATE]: () => jsonResponse({ statusCode: 503, message: "Tandem Co-pilot isn't available right now.", error: 'AI_UNAVAILABLE' }, 503) });
    renderRoute('/insights');
    await userEvent.click(await screen.findByRole('button', { name: 'Generate summary' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Tandem Co-pilot isn't available right now.");
    expect(screen.getByRole('button', { name: 'Generate summary' })).toBeEnabled();
  });

  it('a summary refusal (502 AI_REFUSED) shows its copy and refreshes the usage it consumed', async () => {
    const fetchMock = api({
      [GENERATE]: () => jsonResponse({ statusCode: 502, message: "Co-pilot couldn't produce a summary for this month.", error: 'AI_REFUSED' }, 502),
    });
    renderRoute('/insights');
    await userEvent.click(await screen.findByRole('button', { name: 'Generate summary' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Co-pilot couldn't produce a summary for this month.");
    await waitFor(() => expect(requestUrls(fetchMock, STATUS).length).toBeGreaterThan(1));
  });

  it('a month with nothing to summarize (422) shows the API message', async () => {
    api({ [GENERATE]: () => jsonResponse({ statusCode: 422, message: 'Nothing to summarize yet', error: 'AI_NOTHING_TO_SUMMARIZE' }, 422) });
    renderRoute('/insights');
    await userEvent.click(await screen.findByRole('button', { name: 'Generate summary' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing to summarize yet');
  });
});
