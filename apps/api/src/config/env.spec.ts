import { validateEnv } from './env';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5433/db',
  JWT_ACCESS_SECRET: 'a-real-secret-that-is-long-enough-0123456789',
};
const prod = {
  ...base,
  NODE_ENV: 'production',
  REFRESH_COOKIE_SECURE: 'true',
  REFRESH_COOKIE_SAMESITE: 'lax',
  CORS_ORIGIN: 'https://app.example.com',
  WEB_APP_URL: 'https://app.example.com',
  MAIL_RELAY_URL: 'https://relay.example.com/exec',
  MAIL_RELAY_TOKEN: 'relay-token-placeholder-0123456789abcdef',
  PROXY_SHARED_SECRET: 'proxy-secret-placeholder-0123456789abcdef',
  AI_PROVIDER: 'anthropic',
};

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

  it('production requires a Secure cookie (SameSite Lax or None) and a non-placeholder secret (FOR-104)', () => {
    expect(validateEnv(prod)).toMatchObject({ NODE_ENV: 'production', REFRESH_COOKIE_SAMESITE: 'lax', MAIL_TRANSPORT: 'apps-script' });
    expect(validateEnv({ ...prod, REFRESH_COOKIE_SAMESITE: 'none' }).REFRESH_COOKIE_SAMESITE).toBe('none');
    expect(() => validateEnv({ ...prod, REFRESH_COOKIE_SECURE: 'false' })).toThrow(/REFRESH_COOKIE_SECURE/);
    expect(() => validateEnv({ ...prod, REFRESH_COOKIE_SECURE: undefined })).toThrow(/REFRESH_COOKIE_SECURE/);
    expect(() => validateEnv({ ...prod, REFRESH_COOKIE_SAMESITE: undefined })).toThrow(/REFRESH_COOKIE_SAMESITE/);
    expect(() => validateEnv({ ...prod, JWT_ACCESS_SECRET: 'dev-access-secret-change-me-0123456789abcdef' })).toThrow(/placeholder/);
  });

  it('production has no localhost defaults for WEB_APP_URL and CORS_ORIGIN (FOR-104)', () => {
    for (const WEB_APP_URL of [undefined, 'http://localhost:5173', 'http://app.example.com', 'https://localhost']) {
      expect(() => validateEnv({ ...prod, WEB_APP_URL })).toThrow(/WEB_APP_URL/);
    }
    for (const CORS_ORIGIN of [undefined, 'http://localhost:5173', 'https://app.example.com,http://localhost:5173']) {
      expect(() => validateEnv({ ...prod, CORS_ORIGIN })).toThrow(/CORS_ORIGIN/);
    }
  });

  it('production requires the mail relay and the proxy secret (FOR-104, FOR-113)', () => {
    expect(() => validateEnv({ ...prod, MAIL_RELAY_URL: undefined })).toThrow(/MAIL_RELAY_URL/);
    expect(() => validateEnv({ ...prod, MAIL_RELAY_URL: 'http://relay.example.com/exec' })).toThrow(/MAIL_RELAY_URL/);
    expect(() => validateEnv({ ...prod, MAIL_RELAY_TOKEN: undefined })).toThrow(/MAIL_RELAY_TOKEN/);
    expect(() => validateEnv({ ...prod, MAIL_RELAY_TOKEN: 'short' })).toThrow(/MAIL_RELAY_TOKEN/);
    expect(() => validateEnv({ ...prod, MAIL_TRANSPORT: 'console' })).toThrow(/MAIL_TRANSPORT/);
    expect(() => validateEnv({ ...prod, PROXY_SHARED_SECRET: undefined })).toThrow(/PROXY_SHARED_SECRET/);
    expect(() => validateEnv({ ...prod, PROXY_SHARED_SECRET: 'short' })).toThrow(/PROXY_SHARED_SECRET/);
  });

  it('outside production mail defaults to console; apps-script needs the relay settings', () => {
    expect(validateEnv(base)).toMatchObject({ MAIL_TRANSPORT: 'console', WEB_APP_URL: 'http://localhost:5173', REFRESH_COOKIE_SAMESITE: 'lax' });
    expect(() => validateEnv({ ...base, MAIL_TRANSPORT: 'apps-script' })).toThrow(/MAIL_RELAY_URL/);
    expect(validateEnv({ ...base, MAIL_TRANSPORT: 'apps-script', MAIL_RELAY_URL: prod.MAIL_RELAY_URL, MAIL_RELAY_TOKEN: prod.MAIL_RELAY_TOKEN }).MAIL_TRANSPORT).toBe('apps-script');
  });

  it('REFRESH_REUSE_GRACE_SECONDS defaults to 30 and accepts 0–300 (#86)', () => {
    expect(validateEnv(base).REFRESH_REUSE_GRACE_SECONDS).toBe(30);
    expect(validateEnv({ ...base, REFRESH_REUSE_GRACE_SECONDS: '0' }).REFRESH_REUSE_GRACE_SECONDS).toBe(0);
    for (const v of ['-1', '301', 'abc']) expect(() => validateEnv({ ...base, REFRESH_REUSE_GRACE_SECONDS: v })).toThrow(/REFRESH_REUSE_GRACE_SECONDS/);
  });

  it('no longer reads JWT_REFRESH_SECRET (FOR-113)', () => {
    expect(validateEnv({ ...base, JWT_REFRESH_SECRET: 'x' })).not.toHaveProperty('JWT_REFRESH_SECRET');
  });
});
