import request from 'supertest';
import type { E2eContext } from './helpers';

/** FOR-113: behind the Pages proxy, rate limits key on the forwarded client IP, only with the secret. */
describe('Client IP behind the Pages proxy (e2e)', () => {
  const SECRET = 'e2e-proxy-secret-placeholder-0123456789';
  const saved = { limit: process.env.DEFAULT_THROTTLE_LIMIT, secret: process.env.PROXY_SHARED_SECRET };
  let ctx: E2eContext;
  beforeAll(async () => {
    process.env.DEFAULT_THROTTLE_LIMIT = '3';
    process.env.PROXY_SHARED_SECRET = SECRET;
    // Import after setting env: ConfigModule validates env when AppModule is first loaded.
    const helpers = await import('./helpers');
    ctx = await helpers.createE2eApp('proxyip');
  });
  afterAll(async () => {
    await ctx.close();
    process.env.DEFAULT_THROTTLE_LIMIT = saved.limit;
    if (saved.secret === undefined) delete process.env.PROXY_SHARED_SECRET;
    else process.env.PROXY_SHARED_SECRET = saved.secret;
  });

  const health = (headers: Record<string, string>) => request(ctx.http).get('/api/health').set(headers);
  const viaProxy = (ip: string, secret = SECRET) => ({ 'X-Tandem-Proxy-Secret': secret, 'CF-Connecting-IP': ip });

  it('gives each proxied client its own bucket and ignores the header without the secret', async () => {
    for (let i = 0; i < 3; i++) await health(viaProxy('203.0.113.10')).expect(200);
    await health(viaProxy('203.0.113.10')).expect(429);
    // Another real client behind the same proxy is not affected.
    await health(viaProxy('203.0.113.11')).expect(200);
    // A wrong secret can't borrow a fresh IP: it falls back to the socket IP's bucket.
    for (let i = 0; i < 3; i++) await health(viaProxy(`198.51.100.${i}`, 'wrong-secret')).expect(200);
    await health(viaProxy('198.51.100.99', 'wrong-secret')).expect(429);
  });

  it('never throttles the liveness endpoint', async () => {
    for (let i = 0; i < 6; i++) await request(ctx.http).get('/api/health/live').expect(200, { status: 'ok' });
  });
});
