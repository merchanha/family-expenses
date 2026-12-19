import { FixedClock, RecordingMailService, tokenFromLink } from '../../../common/testing/fakes';
import { hashToken } from '../../../common/secure-token';
import {
  FakeAccessTokens,
  FakePasswordHasher,
  InMemoryPasswordResetTokenRepository,
  InMemoryRefreshTokenRepository,
  InMemoryUserRepository,
} from '../__tests__/fakes';
import {
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  InvalidResetTokenError,
  UserNotFoundError,
} from '../domain/auth.errors';
import { AuthSettings } from '../domain/auth-settings';
import { LoginUseCase } from './login.use-case';
import { LogoutUseCase } from './logout.use-case';
import { RefreshSessionUseCase } from './refresh-session.use-case';
import { RegisterUseCase } from './register.use-case';
import { RequestPasswordResetUseCase } from './request-password-reset.use-case';
import { ResetPasswordUseCase } from './reset-password.use-case';
import { SessionIssuer } from './session-issuer';
import { UpdateLocaleUseCase } from './update-locale.use-case';
import { UpdateProfileUseCase } from './update-profile.use-case';

const DAY = 86_400_000;

function setup(graceSeconds = 30) {
  const clock = new FixedClock();
  const users = new InMemoryUserRepository();
  const refreshTokens = new InMemoryRefreshTokenRepository();
  const resetTokens = new InMemoryPasswordResetTokenRepository(users, refreshTokens);
  const hasher = new FakePasswordHasher();
  const mail = new RecordingMailService();
  const settings = new AuthSettings(30, 30, 'http://web.test', graceSeconds);
  const sessions = new SessionIssuer(refreshTokens, new FakeAccessTokens(), settings, clock);
  return {
    clock,
    users,
    refreshTokens,
    resetTokens,
    mail,
    register: new RegisterUseCase(users, hasher, sessions),
    login: new LoginUseCase(users, hasher, sessions),
    refresh: new RefreshSessionUseCase(refreshTokens, sessions, settings, clock),
    logout: new LogoutUseCase(refreshTokens, clock),
    requestReset: new RequestPasswordResetUseCase(users, resetTokens, mail, settings, clock),
    resetPassword: new ResetPasswordUseCase(resetTokens, hasher, clock),
    updateProfile: new UpdateProfileUseCase(users),
    updateLocale: new UpdateLocaleUseCase(users),
  };
}

const ana = { name: 'Ana', email: 'ana@test.local', password: 'correct-horse' };

describe('RegisterUseCase', () => {
  it('creates the user with a hashed password and starts a session', async () => {
    const t = setup();
    const session = await t.register.execute(ana);
    const user = await t.users.findByEmail(ana.email);
    expect(user?.passwordHash).toBe('hashed:correct-horse');
    expect(session).toMatchObject({ userId: user!.id, accessToken: `access:${user!.id}`, expiresIn: 900 });
    // Only the hash of the refresh token is stored.
    expect(t.refreshTokens.rows).toHaveLength(1);
    expect(t.refreshTokens.rows[0].tokenHash).toBe(hashToken(session.refreshToken));
    expect(session.refreshTokenExpiresAt.getTime()).toBe(t.clock.now().getTime() + 30 * DAY);
  });

  it('defaults the language to ES and accepts an optional locale (P7)', async () => {
    const t = setup();
    const a = await t.register.execute(ana);
    const b = await t.register.execute({ name: 'Ben', email: 'ben@test.local', password: 'correct-horse', locale: 'EN' });
    expect((await t.users.findById(a.userId))?.locale).toBe('ES');
    expect((await t.users.findById(b.userId))?.locale).toBe('EN');
  });

  it('rejects a duplicate email', async () => {
    const t = setup();
    await t.register.execute(ana);
    await expect(t.register.execute({ ...ana, name: 'Other' })).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
  });
});

describe('LoginUseCase', () => {
  it('starts a new token family on valid credentials', async () => {
    const t = setup();
    const first = await t.register.execute(ana);
    const second = await t.login.execute({ email: ana.email, password: ana.password });
    expect(second.userId).toBe(first.userId);
    const [a, b] = t.refreshTokens.rows;
    expect(a.familyId).not.toBe(b.familyId);
  });

  it.each([
    ['wrong password', { email: ana.email, password: 'nope-nope' }],
    ['unknown email', { email: 'ghost@test.local', password: ana.password }],
  ])('rejects %s with the same error', async (_label, input) => {
    const t = setup();
    await t.register.execute(ana);
    await expect(t.login.execute(input)).rejects.toBeInstanceOf(InvalidCredentialsError);
  });
});

describe('RefreshSessionUseCase', () => {
  it('rotates: revokes the old token, issues a new one in the same family', async () => {
    const t = setup();
    const s1 = await t.register.execute(ana);
    const s2 = await t.refresh.execute(s1.refreshToken);
    expect(s2.refreshToken).not.toBe(s1.refreshToken);
    const old = await t.refreshTokens.findByHash(hashToken(s1.refreshToken));
    const next = await t.refreshTokens.findByHash(hashToken(s2.refreshToken));
    expect(old?.revokedAt).not.toBeNull();
    expect(old?.replacedById).toBe(next?.id);
    expect(next?.familyId).toBe(old?.familyId);
    expect(next?.revokedAt).toBeNull();
  });

  it('detects reuse of a rotated token and revokes the whole family', async () => {
    const t = setup();
    const s1 = await t.register.execute(ana);
    const s2 = await t.refresh.execute(s1.refreshToken);
    t.clock.advance(31_000); // outside the grace window (#86)
    await expect(t.refresh.execute(s1.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    // The legit newest token is now dead too.
    await expect(t.refresh.execute(s2.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    expect(t.refreshTokens.rows.every((r) => r.revokedAt)).toBe(true);
  });

  it('does not touch other families (other devices) on reuse', async () => {
    const t = setup();
    const phone = await t.register.execute(ana);
    const laptop = await t.login.execute({ email: ana.email, password: ana.password });
    await t.refresh.execute(phone.refreshToken);
    t.clock.advance(31_000);
    await expect(t.refresh.execute(phone.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    await expect(t.refresh.execute(laptop.refreshToken)).resolves.toMatchObject({ userId: laptop.userId });
  });

  describe('grace window for a lost refresh response (#86, FOR-151)', () => {
    const active = (t: ReturnType<typeof setup>) => t.refreshTokens.rows.filter((r) => !r.revokedAt);

    it('accepts the immediately-previous token once within the window: revokes the unused successor, issues a fresh one', async () => {
      const t = setup();
      const p = await t.register.execute(ana);
      const lost = await t.refresh.execute(p.refreshToken); // response never reached the browser
      t.clock.advance(29_000);
      const retry = await t.refresh.execute(p.refreshToken);
      expect(retry.refreshToken).not.toBe(lost.refreshToken);
      const lostRow = await t.refreshTokens.findByHash(hashToken(lost.refreshToken));
      const retryRow = await t.refreshTokens.findByHash(hashToken(retry.refreshToken));
      expect(lostRow?.revokedAt).not.toBeNull();
      expect(lostRow?.replacedById).toBe(retryRow?.id);
      expect(active(t).map((r) => r.id)).toEqual([retryRow?.id]);
      // The session goes on normally.
      await expect(t.refresh.execute(retry.refreshToken)).resolves.toMatchObject({ userId: p.userId });
    });

    it('treats a second grace use of the same token as reuse', async () => {
      const t = setup();
      const p = await t.register.execute(ana);
      await t.refresh.execute(p.refreshToken);
      const retry = await t.refresh.execute(p.refreshToken);
      await expect(t.refresh.execute(p.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
      await expect(t.refresh.execute(retry.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
      expect(active(t)).toHaveLength(0);
    });

    it('is reuse once the successor has been used (the browser did get it)', async () => {
      const t = setup();
      const p = await t.register.execute(ana);
      const s = await t.refresh.execute(p.refreshToken);
      await t.refresh.execute(s.refreshToken);
      await expect(t.refresh.execute(p.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
      expect(active(t)).toHaveLength(0);
    });

    it('is reuse for tokens older than the immediately-previous one', async () => {
      const t = setup();
      const g = await t.register.execute(ana);
      const p = await t.refresh.execute(g.refreshToken);
      await t.refresh.execute(p.refreshToken);
      await expect(t.refresh.execute(g.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
      expect(active(t)).toHaveLength(0);
    });

    it('is reuse after the window, exactly at the boundary + 1s', async () => {
      const t = setup();
      const p = await t.register.execute(ana);
      await t.refresh.execute(p.refreshToken);
      t.clock.advance(30_001);
      await expect(t.refresh.execute(p.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
      expect(active(t)).toHaveLength(0);
    });

    it('never revives a family that was logged out', async () => {
      const t = setup();
      const p = await t.register.execute(ana);
      const s = await t.refresh.execute(p.refreshToken);
      await t.logout.execute(s.refreshToken);
      await expect(t.refresh.execute(p.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
      expect(active(t)).toHaveLength(0);
    });

    it('a lost race on the same token takes the grace path instead of revoking the family', async () => {
      const t = setup();
      const p = await t.register.execute(ana);
      const [a, b] = await Promise.all([t.refresh.execute(p.refreshToken), t.refresh.execute(p.refreshToken)]);
      expect(a.refreshToken).not.toBe(b.refreshToken);
      expect(active(t)).toHaveLength(1);
    });

    it('REFRESH_REUSE_GRACE_SECONDS=0 turns the grace off', async () => {
      const t = setup(0);
      const p = await t.register.execute(ana);
      await t.refresh.execute(p.refreshToken);
      await expect(t.refresh.execute(p.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
      expect(active(t)).toHaveLength(0);
    });
  });

  it('rejects missing, unknown and expired tokens', async () => {
    const t = setup();
    const s1 = await t.register.execute(ana);
    await expect(t.refresh.execute(undefined)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    await expect(t.refresh.execute('garbage')).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    t.clock.advance(30 * DAY);
    await expect(t.refresh.execute(s1.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
  });
});

describe('LogoutUseCase', () => {
  it('revokes the session family and is idempotent', async () => {
    const t = setup();
    const s1 = await t.register.execute(ana);
    await t.logout.execute(s1.refreshToken);
    await t.logout.execute(s1.refreshToken);
    await t.logout.execute(undefined);
    await expect(t.refresh.execute(s1.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
  });
});

describe('password reset', () => {
  it('sends a link for known emails only, with the same outcome either way', async () => {
    const t = setup();
    await t.register.execute(ana);
    await expect(t.requestReset.execute({ email: 'ghost@test.local' })).resolves.toBeUndefined();
    expect(t.mail.resets).toHaveLength(0);
    await expect(t.requestReset.execute({ email: ana.email })).resolves.toBeUndefined();
    expect(t.mail.resets).toHaveLength(1);
    expect(t.mail.resets[0].link).toMatch(/^http:\/\/web\.test\/reset-password\?token=/);
    // Stored hashed, never raw.
    const raw = tokenFromLink(t.mail.resets[0].link);
    expect(t.resetTokens.rows[0].tokenHash).toBe(hashToken(raw));
  });

  it('updates the password, revokes sessions, and is single-use', async () => {
    const t = setup();
    const session = await t.register.execute(ana);
    await t.requestReset.execute({ email: ana.email });
    const token = tokenFromLink(t.mail.resets[0].link);

    await t.resetPassword.execute({ token, password: 'new-password-1' });
    await expect(t.login.execute({ email: ana.email, password: ana.password })).rejects.toBeInstanceOf(InvalidCredentialsError);
    await expect(t.login.execute({ email: ana.email, password: 'new-password-1' })).resolves.toBeDefined();
    await expect(t.refresh.execute(session.refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    await expect(t.resetPassword.execute({ token, password: 'another-pass' })).rejects.toBeInstanceOf(InvalidResetTokenError);
  });

  it('invalidates older links when a new one is requested, and expires links', async () => {
    const t = setup();
    await t.register.execute(ana);
    await t.requestReset.execute({ email: ana.email });
    await t.requestReset.execute({ email: ana.email });
    const [older, newer] = t.mail.resets.map((m) => tokenFromLink(m.link));
    await expect(t.resetPassword.execute({ token: older, password: 'new-password-1' })).rejects.toBeInstanceOf(InvalidResetTokenError);
    t.clock.advance(30 * 60_000);
    await expect(t.resetPassword.execute({ token: newer, password: 'new-password-1' })).rejects.toBeInstanceOf(InvalidResetTokenError);
    await expect(t.resetPassword.execute({ token: 'unknown', password: 'new-password-1' })).rejects.toBeInstanceOf(InvalidResetTokenError);
  });
});

describe('UpdateProfileUseCase', () => {
  it('renames the caller', async () => {
    const t = setup();
    const s = await t.register.execute(ana);
    await t.updateProfile.execute({ userId: s.userId }, { name: 'Ana María' });
    expect((await t.users.findById(s.userId))?.name).toBe('Ana María');
  });
});

describe('UpdateLocaleUseCase (P7)', () => {
  it("changes only the caller's own language", async () => {
    const t = setup();
    const a = await t.register.execute(ana);
    const b = await t.register.execute({ name: 'Ben', email: 'ben@test.local', password: 'correct-horse' });
    await t.updateLocale.execute({ userId: a.userId }, { locale: 'EN' });
    expect((await t.users.findById(a.userId))?.locale).toBe('EN');
    expect((await t.users.findById(b.userId))?.locale).toBe('ES');
    await t.updateLocale.execute({ userId: a.userId }, { locale: 'ES' });
    expect((await t.users.findById(a.userId))?.locale).toBe('ES');
  });

  it('rejects an unknown user', async () => {
    const t = setup();
    await expect(t.updateLocale.execute({ userId: 'nope' }, { locale: 'EN' })).rejects.toBeInstanceOf(UserNotFoundError);
  });
});
