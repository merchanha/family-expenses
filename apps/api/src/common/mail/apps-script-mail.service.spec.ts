import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { AppsScriptMailService, describeFailure } from './apps-script-mail.service';
import { renderHouseholdInviteMail, renderPasswordResetMail } from './mail-templates';

const TOKEN = 'relay-token-placeholder-0123456789abcdef';
const URL_ = 'https://relay.example.com/exec';
const settings: Record<string, unknown> = {
  MAIL_RELAY_URL: URL_,
  MAIL_RELAY_TOKEN: TOKEN,
  MAIL_RELAY_TIMEOUT_MS: 1000,
  PASSWORD_RESET_TTL_MINUTES: 30,
  INVITE_TTL_DAYS: 7,
};
const config = { get: (key: string) => settings[key] } as unknown as ConfigService<Env, true>;

const reset = { to: 'ana@test.local', locale: 'EN' as const, name: 'Ana', link: 'https://app.example.com/reset-password?token=abc' };
const jsonReply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('AppsScriptMailService (FOR-104)', () => {
  let fetchMock: jest.SpyInstance;
  let warn: jest.SpyInstance;
  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('POSTs { token, to, subject, html, text } as JSON, following the Apps Script redirect', async () => {
    fetchMock.mockResolvedValue(jsonReply({ ok: true }));
    const mail = new AppsScriptMailService(config);
    await mail.sendPasswordReset(reset);
    await mail.drain();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(URL_);
    expect(url).not.toContain(TOKEN);
    expect(init).toMatchObject({ method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'application/json' } });
    expect(JSON.parse(init.body as string)).toEqual({ token: TOKEN, to: reset.to, ...renderPasswordResetMail(reset, 30) });
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not make the caller wait for the relay', async () => {
    let release: (r: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (release = r)));
    const mail = new AppsScriptMailService(config);
    await expect(mail.sendPasswordReset(reset)).resolves.toBeUndefined();
    release(jsonReply({ ok: true }));
    await mail.drain();
  });

  it.each([
    ['a relay error (quota)', () => Promise.resolve(jsonReply({ ok: false, error: 'quota_exceeded' }))],
    ['an HTTP error page', () => Promise.resolve(new Response('<html>nope</html>', { status: 500 }))],
    ['a network failure', () => Promise.reject(new TypeError('fetch failed'))],
    ['a timeout', () => Promise.reject(Object.assign(new Error('timed out'), { name: 'TimeoutError' }))],
  ])('never throws on %s and logs without the token or address', async (_label, reply) => {
    fetchMock.mockImplementation(reply);
    const mail = new AppsScriptMailService(config);
    await expect(mail.sendHouseholdInvite({ to: 'bruno@test.local', locale: 'ES', inviterName: 'Ana', householdName: 'Casa', link: 'https://x/join?token=t' })).resolves.toBeUndefined();
    await mail.drain();
    expect(warn).toHaveBeenCalledTimes(1);
    const logged = String(warn.mock.calls[0][0]);
    expect(logged).toMatch(/household-invite/);
    expect(logged).not.toContain(TOKEN);
    expect(logged).not.toContain('bruno@test.local');
    expect(logged).not.toContain('token=t');
  });
});

describe('mail templates (P7: recipient language)', () => {
  it('writes the reset email in Spanish or English', () => {
    const es = renderPasswordResetMail({ ...reset, locale: 'ES' }, 30);
    const en = renderPasswordResetMail(reset, 30);
    expect(es.subject).toMatch(/Restablecé/);
    expect(es.text).toContain('30 minutos');
    expect(en.subject).toMatch(/Reset your/);
    expect(en.html).toContain(reset.link);
    expect(en.text).toContain(reset.link);
  });

  it('escapes user-supplied names in HTML and keeps the subject on one line', () => {
    const m = renderHouseholdInviteMail({ to: 'b@test.local', locale: 'EN', inviterName: 'Ana\n<b>x</b>', householdName: '"Casa" & <script>', link: 'https://x/join?token=t' }, 7);
    expect(m.subject).not.toMatch(/[\r\n]/);
    expect(m.html).not.toContain('<script>');
    expect(m.html).toContain('&lt;script&gt;');
    expect(m.text).toContain('7 days');
  });
});

describe('describeFailure (FOR-153)', () => {
  it('adds the network code from the fetch cause', () => {
    const err = Object.assign(new TypeError('fetch failed'), {
      cause: Object.assign(new Error('connect ECONNREFUSED 1.2.3.4:443'), { code: 'ECONNREFUSED' }),
    });
    expect(describeFailure(err)).toBe('TypeError (ECONNREFUSED)');
  });

  it('falls back to the cause name, then the error name, and never includes messages', () => {
    const timeout = Object.assign(new TypeError('fetch failed'), { cause: new DOMException('timed out', 'TimeoutError') });
    expect(describeFailure(timeout)).toBe('TypeError (TimeoutError)');
    const plain = new Error('https://script.google.com/macros/s/secret-id/exec unreachable');
    expect(describeFailure(plain)).toBe('Error');
    expect(describeFailure('nope')).toBe('unknown error');
  });
});
