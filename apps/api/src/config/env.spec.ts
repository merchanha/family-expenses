import { validateEnv } from './env';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5433/db',
  JWT_ACCESS_SECRET: 'a-real-secret-that-is-long-enough-0123456789',
};
const prod = { ...base, NODE_ENV: 'production', REFRESH_COOKIE_SECURE: 'true', REFRESH_COOKIE_SAMESITE: 'none', CORS_ORIGIN: 'https://app.example.com' };

describe('validateEnv (FOR-99)', () => {
  it('fails fast without a JWT secret or with a short one', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: undefined })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('accepts the local defaults (lax, insecure cookie on localhost)', () => {
    const env = validateEnv(base);
    expect(env).toMatchObject({ CORS_ORIGIN: 'http://localhost:5173', REFRESH_COOKIE_SECURE: false, DEFAULT_THROTTLE_LIMIT: 300 });
  });

  it('rejects wildcard or malformed CORS origins', () => {
    for (const CORS_ORIGIN of ['*', 'https://*.example.com', 'example.com', 'https://app.example.com/', 'http://a.com,*', '']) {
      expect(() => validateEnv({ ...base, CORS_ORIGIN })).toThrow(/CORS_ORIGIN/);
    }
    expect(validateEnv({ ...base, CORS_ORIGIN: 'https://a.example.com, http://localhost:5173' }).CORS_ORIGIN).toContain('a.example.com');
  });

  it('production requires Secure + SameSite=None and a non-placeholder secret', () => {
    expect(validateEnv(prod).NODE_ENV).toBe('production');
    expect(() => validateEnv({ ...prod, REFRESH_COOKIE_SECURE: 'false', REFRESH_COOKIE_SAMESITE: 'lax' })).toThrow(/REFRESH_COOKIE_SECURE/);
    expect(() => validateEnv({ ...prod, REFRESH_COOKIE_SAMESITE: 'lax' })).toThrow(/production/);
    expect(() => validateEnv({ ...prod, JWT_ACCESS_SECRET: 'dev-access-secret-change-me-0123456789abcdef' })).toThrow(/placeholder/);
  });
});
