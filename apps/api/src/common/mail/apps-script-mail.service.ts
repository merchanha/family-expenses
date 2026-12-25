import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { HouseholdInviteMail, MailService, PasswordResetMail } from './mail.service';
import { renderHouseholdInviteMail, renderPasswordResetMail, type RenderedMail } from './mail-templates';

/** What the relay (infra/mail-relay/Code.gs) answers. */
interface RelayReply {
  ok?: unknown;
  error?: unknown;
}

/**
 * P9 / Decision #2: HTTPS relay built on Google Apps Script, sending from the owner's Gmail.
 * POST { token, to, subject, html, text } as JSON. The token travels in the body (Apps Script
 * can't read headers) so it never shows up in URLs or access logs. Apps Script answers 302 to
 * the result, which fetch follows. Never throws: failures are logged without the token or address.
 */
@Injectable()
export class AppsScriptMailService extends MailService implements OnApplicationShutdown {
  private readonly pending = new Set<Promise<void>>();
  private readonly logger = new Logger(AppsScriptMailService.name);
  private readonly url: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly resetTtlMinutes: number;
  private readonly inviteTtlDays: number;

  constructor(config: ConfigService<Env, true>) {
    super();
    // env.ts guarantees both when MAIL_TRANSPORT=apps-script.
    this.url = config.get('MAIL_RELAY_URL', { infer: true }) ?? '';
    this.token = config.get('MAIL_RELAY_TOKEN', { infer: true }) ?? '';
    this.timeoutMs = config.get('MAIL_RELAY_TIMEOUT_MS', { infer: true });
    this.resetTtlMinutes = config.get('PASSWORD_RESET_TTL_MINUTES', { infer: true });
    this.inviteTtlDays = config.get('INVITE_TTL_DAYS', { infer: true });
  }

  async sendPasswordReset(mail: PasswordResetMail): Promise<void> {
    this.track(this.deliver('password-reset', mail.to, renderPasswordResetMail(mail, this.resetTtlMinutes)));
  }

  async sendHouseholdInvite(mail: HouseholdInviteMail): Promise<void> {
    this.track(this.deliver('household-invite', mail.to, renderHouseholdInviteMail(mail, this.inviteTtlDays)));
  }

  /** Waits for emails still in flight (graceful shutdown, tests). */
  async drain(): Promise<void> {
    await Promise.all([...this.pending]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.drain();
  }

  /**
   * Fire and forget: the request never waits on the relay (a slow relay must not delay or fail the
   * user flow, and forgot-password must not reveal through timing whether an account exists).
   */
  private track(delivery: Promise<void>): void {
    this.pending.add(delivery);
    void delivery.finally(() => this.pending.delete(delivery));
  }

  private async deliver(kind: string, to: string, rendered: RenderedMail): Promise<void> {
    try {
      const res = await fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: this.token, to, ...rendered }),
        redirect: 'follow',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const reply = (await res.json().catch(() => null)) as RelayReply | null;
      if (res.ok && reply?.ok === true) return;
      const reason = typeof reply?.error === 'string' ? reply.error.slice(0, 200) : 'unexpected response';
      this.logger.warn(`Mail relay rejected ${kind} email: HTTP ${res.status}, ${reason}`);
    } catch (err) {
      // FOR-153: fetch wraps network errors as "TypeError: fetch failed"; the useful part is the cause.
      this.logger.warn(`Mail relay request for ${kind} email failed: ${describeFailure(err)}`);
    }
  }
}

/**
 * A log-safe reason for a failed relay call: the error name plus the underlying network code
 * (e.g. "TypeError (ECONNREFUSED)", "TimeoutError"). Never includes messages, which could carry the URL.
 */
export function describeFailure(err: unknown): string {
  if (!(err instanceof Error)) return 'unknown error';
  const cause = (err as Error & { cause?: unknown }).cause;
  const field = (key: 'code' | 'name'): string | undefined =>
    cause && typeof cause === 'object' && key in cause && typeof (cause as Record<string, unknown>)[key] === 'string'
      ? ((cause as Record<string, unknown>)[key] as string)
      : undefined;
  // DOMException (e.g. TimeoutError) has a numeric `code`, so fall back to its name.
  const code = field('code') ?? field('name');
  return code && /^[A-Za-z_]{1,40}$/.test(code) ? `${err.name} (${code})` : err.name;
}
