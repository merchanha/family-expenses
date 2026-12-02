import type { Locale } from '@tandem/shared';
import { FixedClock } from '../../../common/testing/fakes';
import { AiAllowance } from '../application/ai-allowance';
import { AiSettings } from '../application/ai-settings';
import { FinanceContextAssembler } from '../application/finance-context.assembler';
import { HouseholdTimezoneQuery } from '../application/household-timezone.query';
import { UserLocaleQuery } from '../application/user-locale.query';
import { AiTextGenerator, type AiTextRequest, type AiTextResult } from '../domain/ai-text-generator';
import { AiSummaryRepository, AiUsageRepository, type AiUsageKind, type StoredSummary } from '../domain/ai-usage.repository';
import type { FinanceContext } from '../domain/finance-context';
import { sampleContext } from './fixtures';

export class InMemoryAiUsageRepository extends AiUsageRepository {
  readonly rows = new Map<string, number>();
  private key = (h: string, d: string, k: AiUsageKind) => `${h}|${d}|${k}`;
  async reserve(householdId: string, day: string, kind: AiUsageKind, limit: number): Promise<boolean> {
    const k = this.key(householdId, day, kind);
    const count = this.rows.get(k) ?? 0;
    if (count >= limit) return false;
    this.rows.set(k, count + 1);
    return true;
  }
  async refund(householdId: string, day: string, kind: AiUsageKind): Promise<void> {
    const k = this.key(householdId, day, kind);
    this.rows.set(k, Math.max(0, (this.rows.get(k) ?? 0) - 1));
  }
  async counts(householdId: string, day: string): Promise<Record<AiUsageKind, number>> {
    return { QUESTION: this.rows.get(this.key(householdId, day, 'QUESTION')) ?? 0, SUMMARY: this.rows.get(this.key(householdId, day, 'SUMMARY')) ?? 0 };
  }
}

export class InMemoryAiSummaryRepository extends AiSummaryRepository {
  readonly rows = new Map<string, StoredSummary>();
  async find(householdId: string, year: number, month: number, locale: Locale): Promise<StoredSummary | null> {
    return this.rows.get(`${householdId}|${year}|${month}|${locale}`) ?? null;
  }
  async upsert(householdId: string, locale: Locale, s: StoredSummary): Promise<void> {
    this.rows.set(`${householdId}|${s.year}|${s.month}|${locale}`, s);
  }
}

const stats = { model: 'test', inputTokens: 10, outputTokens: 5 };

/** Returns the scripted result (or throws it) and records every request. */
export class ScriptedTextGenerator extends AiTextGenerator {
  readonly requests: AiTextRequest[] = [];
  next: AiTextResult | Error = { outcome: 'completed', text: '{"answer":"ok","offTopic":false}', stats };
  constructor(public available = true) {
    super();
  }
  reply(text: string, outcome: 'completed' | 'truncated' = 'completed'): void {
    this.next = { outcome, text, stats };
  }
  refuse(): void {
    this.next = { outcome: 'refused', stats };
  }
  async generate(request: AiTextRequest): Promise<AiTextResult> {
    this.requests.push(request);
    if (this.next instanceof Error) throw this.next;
    return this.next;
  }
}

/** An assembler that returns a fixed context (the real one is covered by its own spec and e2e). */
export class StubAssembler extends FinanceContextAssembler {
  calls = 0;
  constructor(public context: FinanceContext = sampleContext()) {
    super(...([null, null, null, null, null, null, null] as unknown as ConstructorParameters<typeof FinanceContextAssembler>));
  }
  async assemble(): Promise<FinanceContext> {
    this.calls += 1;
    return this.context;
  }
}

export class FixedTimezone extends HouseholdTimezoneQuery {
  constructor(private readonly tz = 'America/Argentina/Buenos_Aires') {
    super(null as unknown as ConstructorParameters<typeof HouseholdTimezoneQuery>[0]);
  }
  async execute(): Promise<string> {
    return this.tz;
  }
}

/** Per-user locale for tests (defaults to ES, like User.locale). */
export class FixedLocales extends UserLocaleQuery {
  readonly byUser = new Map<string, Locale>();
  constructor() {
    super(null as unknown as ConstructorParameters<typeof UserLocaleQuery>[0]);
  }
  set(userId: string, locale: Locale): this {
    this.byUser.set(userId, locale);
    return this;
  }
  async execute(userId: string): Promise<Locale> {
    return this.byUser.get(userId) ?? 'ES';
  }
}

export function allowanceFor(opts: { questions?: number; summaries?: number; clock?: FixedClock; usage?: InMemoryAiUsageRepository } = {}) {
  const usage = opts.usage ?? new InMemoryAiUsageRepository();
  const settings = new AiSettings(true, opts.questions ?? 20, opts.summaries ?? 3);
  const clock = opts.clock ?? new FixedClock(new Date('2026-11-29T15:00:00.000Z'));
  return { usage, settings, clock, allowance: new AiAllowance(usage, settings, clock, new FixedTimezone()) };
}
