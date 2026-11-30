import { MockLanguageModelV4 } from 'ai/test';
import type { FinanceContext } from '../domain/finance-context';
import { DATA_CLOSE, DATA_OPEN, SUMMARY_TASK_MARKER } from '../domain/prompts';

/** How the fake answers. Chosen per question by a [[trigger]]; there is no env switch. */
export type FakeMode = 'ok' | 'error' | 'refusal' | 'invent' | 'html' | 'invalid';
type CallOptions = Parameters<MockLanguageModelV4['doGenerate']>[0];
type GenerateResult = Awaited<ReturnType<MockLanguageModelV4['doGenerate']>>;

/** Thrown by the fake in `error` mode; the adapter turns it into AiProviderFailure like a real error. */
export class FakeProviderError extends Error {}

/** An amount that never appears in test data, for the grounding check (`invent`). */
export const INVENTED_AMOUNT = '$ 987.654,32';
/** #52: the [[html]] reply contains this; the web must render it as plain text. */
export const FAKE_HTML = '<b>x</b><script>alert(1)</script>';

const TRIGGERS: Record<string, FakeMode> = {
  '[[refuse]]': 'refusal',
  '[[invent]]': 'invent',
  '[[error]]': 'error',
  '[[html]]': 'html',
  '[[invalid]]': 'invalid',
};

/** "1234.50" → "$ 1.234,50" (es-AR), string-only: the fake does no money math either. */
export function formatArs(amount: string): string {
  const negative = amount.startsWith('-');
  const [int, dec = '00'] = amount.replace('-', '').split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negative ? '-' : ''}$ ${grouped},${dec}`;
}

const textOf = (m: CallOptions['prompt'][number]): string =>
  typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? p.text : '')).join('');

function readPrompt(options: CallOptions): { isSummary: boolean; context: FinanceContext | null; lastUser: string } {
  const isSummary = options.prompt.some((m) => m.role === 'system' && m.content.includes(SUMMARY_TASK_MARKER));
  const users = options.prompt.filter((m) => m.role === 'user').map(textOf);
  const dataText = users.find((t) => t.includes(DATA_OPEN)) ?? '';
  const start = dataText.indexOf(DATA_OPEN);
  const end = dataText.indexOf(DATA_CLOSE);
  let context: FinanceContext | null = null;
  try {
    context = start >= 0 && end > start ? (JSON.parse(dataText.slice(start + DATA_OPEN.length, end)) as FinanceContext) : null;
  } catch {
    context = null;
  }
  return { isSummary, context, lastUser: users[users.length - 1] ?? '' };
}

function summaryJson(c: FinanceContext): string {
  const t = c.totals;
  const top = c.expenseCategories[0];
  const budgeted = c.expenseCategories.find((e) => e.budget !== null && e.utilizationPercent !== null);
  const narrative =
    `From ${c.period.from} to ${c.period.to} the household recorded income of ${formatArs(t.income)} and expenses of ` +
    `${formatArs(t.expenses)}, a Net Cash Flow Buffer of ${formatArs(t.netCashFlowBuffer)}.` +
    (top ? ` The biggest expense category was ${top.name} at ${formatArs(top.spent)}.` : '');
  const highlights = [
    { kind: 'INCOME', text: `Income was ${formatArs(t.income)}.` },
    ...(top ? [{ kind: 'SPENDING', text: `${top.name} was the top category at ${formatArs(top.spent)}.` }] : []),
    ...(budgeted ? [{ kind: 'BUDGET', text: `${budgeted.name} used ${budgeted.utilizationPercent}% of its budget.` }] : []),
    { kind: 'SAVINGS', text: `${formatArs(t.savingsContributions)} went to savings goals.` },
  ];
  const suggestions = top
    ? [
        {
          kind: 'SPENDING_REDUCTION',
          title: `Review ${top.name}`,
          rationale: `${top.name} was ${formatArs(top.spent)} this month; trimming 10% is one option you could consider. You decide.`,
        },
      ]
    : [];
  return JSON.stringify({ narrative, highlights, suggestions });
}

function answerJson(c: FinanceContext, prefix = ''): string {
  const answer =
    `${prefix}From ${c.period.from} to ${c.period.to} your expenses were ${formatArs(c.totals.expenses)} ` +
    `and your income was ${formatArs(c.totals.income)}. You decide what to change.`;
  return JSON.stringify({ answer, offTopic: false });
}

const usage = (): GenerateResult['usage'] => ({
  inputTokens: { total: 1000, noCache: 1000, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 100, text: 100, reasoning: 0 },
});

const textResult = (text: string): GenerateResult => ({
  content: [{ type: 'text', text }],
  finishReason: { unified: 'stop', raw: 'end_turn' },
  usage: usage(),
  warnings: [],
});

/**
 * Deterministic, offline provider for dev, tests and QA (decision #52). Answers only with figures it
 * reads from the data block. Behaviour = a [[trigger]] in the user's question, else `defaultMode`
 * (always 'ok' in the app; tests pass another mode to exercise summary failures).
 * The SDK mock records every call (`doGenerateCalls`), so e2e tests can assert on the exact prompt.
 */
export function createFakeLanguageModel(defaultMode: FakeMode = 'ok'): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    provider: 'tandem-fake',
    modelId: 'fake',
    doGenerate: async (options) => {
      const { isSummary, context, lastUser } = readPrompt(options);
      const trigger = Object.keys(TRIGGERS).find((k) => lastUser.includes(k));
      const mode = trigger ? TRIGGERS[trigger] : defaultMode;
      if (mode === 'error') throw new FakeProviderError('fake provider error');
      if (mode === 'refusal') {
        return { content: [], finishReason: { unified: 'content-filter', raw: 'refusal' }, usage: usage(), warnings: [] };
      }
      if (mode === 'invalid' || !context) return textResult('This is not the JSON you asked for.');
      if (isSummary) {
        const json = summaryJson(context);
        if (mode === 'invent') return textResult(json.replace(formatArs(context.totals.income), INVENTED_AMOUNT));
        if (mode === 'html') return textResult(json.replace('From ', `${FAKE_HTML} From `));
        return textResult(json);
      }
      if (mode === 'invent') return textResult(JSON.stringify({ answer: `You spent ${INVENTED_AMOUNT} on dining.`, offTopic: false }));
      if (mode === 'html') return textResult(answerJson(context, `${FAKE_HTML} `));
      return textResult(answerJson(context));
    },
  });
}
