import request from 'supertest';
import { apiErrorSchema, isApiErrorCode } from '@tandem/shared';
import { bearer, createE2eApp, PASSWORD, registerUser, type E2eContext } from './helpers';

/** P7 (FOR-120): every error body has a stable ApiErrorCode in `error`, with the English message kept. */
describe('Error codes (e2e)', () => {
  let ctx: E2eContext;
  beforeAll(async () => (ctx = await createE2eApp('err')));
  afterAll(() => ctx.close());

  const codeOf = (res: request.Response) => {
    const body = apiErrorSchema.parse(res.body);
    expect(isApiErrorCode(body.error)).toBe(true);
    expect(body.message.length).toBeGreaterThan(0);
    return body.error;
  };

  it('framework errors map to generic codes, never to Nest phrases', async () => {
    expect(codeOf(await request(ctx.http).get('/api/does-not-exist').expect(404))).toBe('NOT_FOUND');
    const malformed = await request(ctx.http)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{bad json')
      .expect(400);
    expect(codeOf(malformed)).toBe('BAD_REQUEST');
  });

  it('auth, validation, onboarding and CSRF errors carry their codes', async () => {
    expect(codeOf(await request(ctx.http).get('/api/transactions').expect(401))).toBe('UNAUTHENTICATED');
    expect(codeOf(await request(ctx.http).post('/api/auth/login').send({ email: 'x' }).expect(400))).toBe('VALIDATION_FAILED');
    const user = await registerUser(ctx, 'codes');
    expect(codeOf(await request(ctx.http).post('/api/auth/login').send({ email: user.email, password: `${PASSWORD}x` }).expect(401))).toBe(
      'INVALID_CREDENTIALS',
    );
    expect(codeOf(await request(ctx.http).post('/api/auth/register').send({ name: 'Dup', email: user.email, password: PASSWORD }).expect(409))).toBe(
      'EMAIL_TAKEN',
    );
    expect(codeOf(await request(ctx.http).get('/api/transactions').set(bearer(user.accessToken)).expect(403))).toBe('HOUSEHOLD_REQUIRED');
    expect(codeOf(await request(ctx.http).post('/api/auth/refresh').expect(403))).toBe('CSRF_HEADER_MISSING');
  });
});
