import request from 'supertest';
import { createE2eApp, type E2eContext } from './helpers';

/** FOR-99 (#44): baseline headers without helmet; CORS only for CORS_ORIGIN with credentials. */
describe('Security headers and CORS (e2e)', () => {
  let ctx: E2eContext;
  beforeAll(async () => {
    ctx = await createE2eApp('sec');
  });
  afterAll(() => ctx.close());

  it('sets nosniff, no-referrer, DENY framing and no-store, and hides X-Powered-By', async () => {
    for (const res of [await request(ctx.http).get('/api/health'), await request(ctx.http).get('/api/transactions')]) {
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['referrer-policy']).toBe('no-referrer');
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['x-powered-by']).toBeUndefined();
    }
  });

  it('allows credentials only for the configured origin', async () => {
    const allowed = process.env.CORS_ORIGIN?.split(',')[0].trim() ?? 'http://localhost:5173';
    const ok = await request(ctx.http).options('/api/auth/refresh').set('Origin', allowed).set('Access-Control-Request-Method', 'POST');
    expect(ok.headers['access-control-allow-origin']).toBe(allowed);
    expect(ok.headers['access-control-allow-credentials']).toBe('true');
    const evil = await request(ctx.http).options('/api/auth/refresh').set('Origin', 'https://evil.example').set('Access-Control-Request-Method', 'POST');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });
});
