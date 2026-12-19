import request from 'supertest';
import { Clock } from '../src/common/clock';
import { FixedClock } from '../src/common/testing/fakes';
import { bearer, cookieHeader, createE2eApp, CSRF, E2eContext, refreshCookieOf, registerUser, setCookieHeader } from './helpers';

/** Decision #86 (FOR-151): a lost refresh response must not sign the user out; reuse detection stays. */
describe('Refresh grace window (e2e)', () => {
  let ctx: E2eContext;
  // Injected clock at real time, so access JWTs (real time) stay valid while the test moves it forward.
  const clock = new FixedClock(new Date());
  beforeAll(async () => (ctx = await createE2eApp('rgrace', (b) => b.overrideProvider(Clock).useValue(clock))));
  afterAll(() => ctx.close());

  const refresh = (token: string) => request(ctx.http).post('/api/auth/refresh').set(CSRF).set('Cookie', cookieHeader(token));
  const activeTokens = (userId: string) => ctx.prisma.refreshToken.count({ where: { userId, revokedAt: null } });

  it('(a) a reload during a refresh does not sign the user out', async () => {
    const u = await registerUser(ctx, 'reload');
    // The response (and its Set-Cookie) is lost: the browser still holds the previous token.
    await refresh(u.refreshToken).expect(200);
    clock.advance(10_000);
    const retry = await refresh(u.refreshToken).expect(200);
    const next = refreshCookieOf(retry)!;
    expect(next).toBeDefined();
    await request(ctx.http).get('/api/auth/me').set(bearer(retry.body.accessToken as string)).expect(200);
    // Only the reissued token is alive, and the session continues normally.
    expect(await activeTokens(u.id)).toBe(1);
    await refresh(next).expect(200);
  });

  it('(b) the old token used after the window still revokes the family', async () => {
    const u = await registerUser(ctx, 'late');
    const r1 = await refresh(u.refreshToken).expect(200);
    const legit = refreshCookieOf(r1)!;
    clock.advance(31_000);
    const stolen = await refresh(u.refreshToken).expect(401);
    expect(stolen.body).toMatchObject({ error: 'INVALID_REFRESH_TOKEN' });
    expect(setCookieHeader(stolen)).toMatch(/tandem_rt=;/);
    await refresh(legit).expect(401);
    expect(await activeTokens(u.id)).toBe(0);
  });

  it('(c) a second grace use of the same token is reuse', async () => {
    const u = await registerUser(ctx, 'twice');
    await refresh(u.refreshToken).expect(200);
    const graced = refreshCookieOf(await refresh(u.refreshToken).expect(200))!;
    await refresh(u.refreshToken).expect(401);
    await refresh(graced).expect(401);
    expect(await activeTokens(u.id)).toBe(0);
  });

  it('concurrent refreshes with the same token both succeed and leave one live token', async () => {
    const u = await registerUser(ctx, 'tabs');
    const [a, b] = await Promise.all([refresh(u.refreshToken), refresh(u.refreshToken)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await activeTokens(u.id)).toBe(1);
  });

  it("(d) one user's grace or revocation never touches another user's sessions", async () => {
    const ana = await registerUser(ctx, 'iso-ana');
    const bruno = await registerUser(ctx, 'iso-bruno');
    await refresh(ana.refreshToken).expect(200);
    await refresh(ana.refreshToken).expect(200); // grace
    await refresh(ana.refreshToken).expect(401); // reuse → Ana's family revoked
    expect(await activeTokens(ana.id)).toBe(0);
    expect(await activeTokens(bruno.id)).toBe(1);
    const b = await refresh(bruno.refreshToken).expect(200);
    const me = await request(ctx.http).get('/api/auth/me').set(bearer(b.body.accessToken as string)).expect(200);
    expect(me.body).toMatchObject({ user: { id: bruno.id } });
  });
});
