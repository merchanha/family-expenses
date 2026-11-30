import { z } from 'zod';

/** The placeholder secrets shipped in .env.example; refused in production (FOR-99). */
const EXAMPLE_SECRETS = ['dev-access-secret-change-me-0123456789abcdef'];

/** Comma-separated explicit http(s) origins. No wildcard: CORS runs with credentials (#5, #44). */
const corsOriginSchema = z
  .string()
  .default('http://localhost:5173')
  .refine(
    (v) =>
      v.split(',').every((o) => {
        const origin = o.trim();
        if (origin === '' || origin.includes('*')) return false;
        try {
          const u = new URL(origin);
          return (u.protocol === 'http:' || u.protocol === 'https:') && u.origin === origin;
        } catch {
          return false;
        }
      }),
    'CORS_ORIGIN must list explicit http(s) origins (no "*", no path)',
  );

const booleanString = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3001),
    DATABASE_URL: z.string().url(),
    CORS_ORIGIN: corsOriginSchema,
    /** Public web origin used to build links in emails (reset password, invites). */
    WEB_APP_URL: z.string().url().default('http://localhost:5173'),
    JWT_ACCESS_SECRET: z.string().min(32),
    /** Unused since P1 (refresh tokens are opaque + hashed, Decision #5). Kept optional for old .env files. */
    JWT_REFRESH_SECRET: z.string().min(32).optional(),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    REFRESH_COOKIE_SECURE: booleanString.default('false'),
    REFRESH_COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(30),
    INVITE_TTL_DAYS: z.coerce.number().int().positive().default(7),
    /** Per-IP limit on credential endpoints (in-memory, per instance — acceptable for MVP). */
    AUTH_THROTTLE_LIMIT: z.coerce.number().int().positive().default(10),
    /** Per-IP limit on POST /auth/refresh, same window as AUTH_THROTTLE_TTL_SECONDS. */
    AUTH_REFRESH_THROTTLE_LIMIT: z.coerce.number().int().positive().default(120),
    AUTH_THROTTLE_TTL_SECONDS: z.coerce.number().int().positive().default(60),
    /** Per-IP limit on every route, same window (FOR-99). */
    DEFAULT_THROTTLE_LIMIT: z.coerce.number().int().positive().default(300),
    /** AI Insights feature flag (#45): on only when exactly "true". Off by default. */
    AI_INSIGHTS_ENABLED: z
      .string()
      .optional()
      .transform((v) => v === 'true'),
    /** `fake` = deterministic offline provider (dev/tests). Default: anthropic in production, fake elsewhere. */
    AI_PROVIDER: z.enum(['anthropic', 'fake']).optional(),
    AI_MODEL: z.string().min(1).default('claude-opus-5-5'),
    /** Optional: without it the anthropic provider is "not available" (503), the app still boots (#45). */
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    /** Per household, per calendar day in the household timezone (#46). */
    AI_DAILY_QUESTION_LIMIT: z.coerce.number().int().positive().default(20),
    AI_DAILY_SUMMARY_LIMIT: z.coerce.number().int().positive().default(3),
    AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(2048),
    AI_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  })
  .transform(({ AI_PROVIDER, ...e }) => ({
    ...e,
    AI_PROVIDER: AI_PROVIDER ?? (e.NODE_ENV === 'production' ? ('anthropic' as const) : ('fake' as const)),
  }))
  // The fake provider must never answer real users (#45).
  .refine((e) => e.NODE_ENV !== 'production' || e.AI_PROVIDER !== 'fake', {
    message: 'AI_PROVIDER=fake is not allowed in production',
    path: ['AI_PROVIDER'],
  })
  .refine((e) => e.REFRESH_COOKIE_SAMESITE !== 'none' || e.REFRESH_COOKIE_SECURE, {
    message: 'REFRESH_COOKIE_SAMESITE=none requires REFRESH_COOKIE_SECURE=true',
    path: ['REFRESH_COOKIE_SECURE'],
  })
  // Production is cross-site (Pages → Cloud Run): the refresh cookie must be Secure + SameSite=None (#5).
  .refine((e) => e.NODE_ENV !== 'production' || (e.REFRESH_COOKIE_SECURE && e.REFRESH_COOKIE_SAMESITE === 'none'), {
    message: 'In production the refresh cookie must use REFRESH_COOKIE_SECURE=true and REFRESH_COOKIE_SAMESITE=none',
    path: ['REFRESH_COOKIE_SECURE'],
  })
  .refine((e) => e.NODE_ENV !== 'production' || !EXAMPLE_SECRETS.includes(e.JWT_ACCESS_SECRET), {
    message: 'JWT_ACCESS_SECRET is the .env.example placeholder; set a real secret in production',
    path: ['JWT_ACCESS_SECRET'],
  });
export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return parsed.data;
}
