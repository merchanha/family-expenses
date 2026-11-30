import type { Locale } from '@tandem/shared';
import { MockLanguageModelV4 } from 'ai/test';
import type { FinanceContext } from '../domain/finance-context';
import { DATA_CLOSE, DATA_OPEN, LANGUAGE_MARKER, SUMMARY_TASK_MARKER } from '../domain/prompts';

/** How the fake answers. Chosen per question by a [[trigger]]; there is no env switch. */
export type FakeMode = 'ok' | 'error' | 'refusal' | 'invent' | 'html' | 'invalid';
type CallOptions = Parameters<MockLanguageModelV4['doGenerate']>[0];
type GenerateResult = Awaited<ReturnType<MockLanguageModelV4['doGenerate']>>;

/** Thrown by the fake in `error` mode; the adapter turns it into AiProviderFailure like a real error. */
export class FakeProviderError extends Error {}

/** Amounts that never appear in test data, for the grounding check (`invent`), in each locale's format. */
export const INVENTED_AMOUNT: Readonly<Record<Locale, string>> = { ES: '$ 987.654,32', EN: 'ARS 987,654.32' };
/** #52: the [[html]] reply contains this; the web must render it as plain text. */
export const FAKE_HTML = '<b>x</b><script>alert(1)</script>';

const TRIGGERS: Record<string, FakeMode> = {
  '[[refuse]]': 'refusal',
  '[[invent]]': 'invent',
  '[[error]]': 'error',
  '[[html]]': 'html',
  '[[invalid]]': 'invalid',
};

const textOf = (m: CallOptions['prompt'][number]): string =>
  typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? p.text : '')).join('');

interface ReadPrompt {
  isSummary: boolean;
  locale: Locale;
  context: FinanceContext | null;
  lastUser: string;
}

function readPrompt(options: CallOptions): ReadPrompt {
  const system = options.prompt.filter((m) => m.role === 'system').map(textOf);
  const isSummary = system.some((t) => t.includes(SUMMARY_TASK_MARKER));
  // P7: the reply language is a frozen line in the task instructions (#61).
  const locale: Locale = system.some((t) => t.includes(`${LANGUAGE_MARKER} EN`)) ? 'EN' : 'ES';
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
  return { isSummary, locale, context, lastUser: users[users.length - 1] ?? '' };
}

/**
 * Copy per locale. Every figure is copied verbatim from the data block, where the API already
 * formatted it for the reader (es-AR or en-US), exactly as a well-behaved model would.
 */
const COPY = {
  ES: {
    narrative: (c: FinanceContext, top: FinanceContext['expenseCategories'][number] | undefined) =>
      `Del ${c.period.from} al ${c.period.to} el hogar registró ingresos por ${c.totals.income} y gastos por ` +
      `${c.totals.expenses}, con un Colchón de flujo neto de ${c.totals.netCashFlowBuffer}.` +
      (top ? ` La categoría con más gasto fue ${top.name}, con ${top.spent}.` : ''),
    income: (c: FinanceContext) => `Los ingresos fueron ${c.totals.income}.`,
    top: (name: string, spent: string) => `${name} fue la categoría principal, con ${spent}.`,
    budget: (name: string, pct: string) => `${name} usó el ${pct} de su presupuesto.`,
    savings: (c: FinanceContext) => `${c.totals.savingsContributions} fueron a metas de ahorro.`,
    title: (name: string) => `Revisar ${name}`,
    rationale: (name: string, spent: string) =>
      `${name} sumó ${spent} este mes; recortar un 10 % es una opción que podrían considerar. Ustedes deciden.`,
    answer: (c: FinanceContext) =>
      `Del ${c.period.from} al ${c.period.to} sus gastos fueron ${c.totals.expenses} y sus ingresos ${c.totals.income}. ` +
      `Ustedes deciden qué cambiar.`,
    invented: (amount: string) => `Gastaron ${amount} en salidas.`,
  },
  EN: {
    narrative: (c: FinanceContext, top: FinanceContext['expenseCategories'][number] | undefined) =>
      `From ${c.period.from} to ${c.period.to} the household recorded income of ${c.totals.income} and expenses of ` +
      `${c.totals.expenses}, a Net Cash Flow Buffer of ${c.totals.netCashFlowBuffer}.` +
      (top ? ` The biggest expense category was ${top.name} at ${top.spent}.` : ''),
    income: (c: FinanceContext) => `Income was ${c.totals.income}.`,
    top: (name: string, spent: string) => `${name} was the top category at ${spent}.`,
    budget: (name: string, pct: string) => `${name} used ${pct} of its budget.`,
    savings: (c: FinanceContext) => `${c.totals.savingsContributions} went to savings goals.`,
    title: (name: string) => `Review ${name}`,
    rationale: (name: string, spent: string) =>
      `${name} was ${spent} this month; trimming 10% is one option you could consider. You decide.`,
    answer: (c: FinanceContext) =>
      `From ${c.period.from} to ${c.period.to} your expenses were ${c.totals.expenses} and your income was ${c.totals.income}. ` +
      `You decide what to change.`,
    invented: (amount: string) => `You spent ${amount} on dining.`,
  },
} as const;

function summaryJson(c: FinanceContext, locale: Locale): string {
  const copy = COPY[locale];
  const top = c.expenseCategories[0];
  const budgeted = c.expenseCategories.find((e) => e.budget !== null && e.utilizationPercent !== null);
  const highlights = [
    { kind: 'INCOME', text: copy.income(c) },
    ...(top ? [{ kind: 'SPENDING', text: copy.top(top.name, top.spent) }] : []),
    ...(budgeted?.utilizationPercent ? [{ kind: 'BUDGET', text: copy.budget(budgeted.name, budgeted.utilizationPercent) }] : []),
    { kind: 'SAVINGS', text: copy.savings(c) },
  ];
  const suggestions = top ? [{ kind: 'SPENDING_REDUCTION', title: copy.title(top.name), rationale: copy.rationale(top.name, top.spent) }] : [];
  return JSON.stringify({ narrative: copy.narrative(c, top), highlights, suggestions });
}

const answerJson = (c: FinanceContext, locale: Locale, prefix = ''): string =>
  JSON.stringify({ answer: `${prefix}${COPY[locale].answer(c)}`, offTopic: false });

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
 * reads from the data block, in the reply language of the instructions (P7). Behaviour = a [[trigger]] in the user's question, else `defaultMode`
 * (always 'ok' in the app; tests pass another mode to exercise summary failures).
 * The SDK mock records every call (`doGenerateCalls`), so e2e tests can assert on the exact prompt.
 */
export function createFakeLanguageModel(defaultMode: FakeMode = 'ok'): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    provider: 'tandem-fake',
    modelId: 'fake',
    doGenerate: async (options) => {
      const { isSummary, locale, context, lastUser } = readPrompt(options);
      const trigger = Object.keys(TRIGGERS).find((k) => lastUser.includes(k));
      const mode = trigger ? TRIGGERS[trigger] : defaultMode;
      if (mode === 'error') throw new FakeProviderError('fake provider error');
      if (mode === 'refusal') {
        return { content: [], finishReason: { unified: 'content-filter', raw: 'refusal' }, usage: usage(), warnings: [] };
      }
      if (mode === 'invalid' || !context) return textResult('This is not the JSON you asked for.');
      if (isSummary) {
        const json = summaryJson(context, locale);
        if (mode === 'invent') return textResult(json.replace(context.totals.income, INVENTED_AMOUNT[locale]));
        if (mode === 'html') return textResult(json.replace('From ', `${FAKE_HTML} From `));
        return textResult(json);
      }
      if (mode === 'invent') return textResult(JSON.stringify({ answer: COPY[locale].invented(INVENTED_AMOUNT[locale]), offTopic: false }));
      if (mode === 'html') return textResult(answerJson(context, locale, `${FAKE_HTML} `));
      return textResult(answerJson(context, locale));
    },
  });
}
