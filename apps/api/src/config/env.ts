import { z } from 'zod';

/** The placeholder secrets shipped in .env.example; refused in production (FOR-99). */
const EXAMPLE_SECRETS = ['dev-access-secret-change-me-0123456789abcdef'];

/** Comma-separated explicit http(s) origins. No wildcard: CORS runs with credentials (#5, #44). */
const corsOriginSchema = z
  .string()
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

/** Local-only defaults. Production must set these explicitly (FOR-104): no localhost in emails or CORS. */
const DEV_WEB_ORIGIN = 'http://localhost:5173';

function isPublicHttpsUrl(value: string): boolean {
  try {
    const u = new URL(value);
    const host = u.hostname.toLowerCase();
    const local = host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '[::1]';
    return u.protocol === 'https:' && !local;
  } catch {
    return false;
  }
}

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3001),
    DATABASE_URL: z.string().url(),
    /** Web origin(s) allowed by CORS. Defaults to the Vite dev server outside production only. */
    CORS_ORIGIN: corsOriginSchema.optional(),
    /** Public web origin used to build links in emails (reset password, invites). Required in production. */
    WEB_APP_URL: z.string().url().optional(),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    /**
     * Decision #86 (FOR-151): within this many seconds of a rotation, the immediately-previous
     * refresh token may be presented once more (a lost refresh response) without revoking the
     * family. 0 turns the grace off; capped at 5 minutes.
     */
    REFRESH_REUSE_GRACE_SECONDS: z.coerce.number().int().min(0).max(300).default(30),
    /** Refresh cookie flags. Defaults (insecure, lax) apply outside production only. */
    REFRESH_COOKIE_SECURE: booleanString.optional(),
    REFRESH_COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).optional(),
    /** `console` logs mail (dev/tests, the default outside production); `apps-script` POSTs to the relay (P9). */
    MAIL_TRANSPORT: z.enum(['console', 'apps-script']).optional(),
    /** Google Apps Script web app URL (https://script.google.com/macros/s/.../exec). */
    MAIL_RELAY_URL: z.string().url().optional(),
    /** Secret shared with the relay. Sent in the JSON body, never in the URL. */
    MAIL_RELAY_TOKEN: z.string().min(32).optional(),
    MAIL_RELAY_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
    /**
     * Secret the Cloudflare Pages proxy sends as X-Tandem-Proxy-Secret. Only when it matches is the
     * client IP taken from CF-Connecting-IP (rate limiting, logs). Required in production (FOR-113).
     */
    PROXY_SHARED_SECRET: z.string().min(32).optional(),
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
  .superRefine((e, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    const transport = e.MAIL_TRANSPORT ?? (e.NODE_ENV === 'production' ? 'apps-script' : 'console');
    if (transport === 'apps-script') {
      if (!e.MAIL_RELAY_URL || !e.MAIL_RELAY_URL.startsWith('https://')) issue('MAIL_RELAY_URL', 'MAIL_TRANSPORT=apps-script requires an https MAIL_RELAY_URL');
      if (!e.MAIL_RELAY_TOKEN) issue('MAIL_RELAY_TOKEN', 'MAIL_TRANSPORT=apps-script requires MAIL_RELAY_TOKEN');
    }
    if (e.NODE_ENV !== 'production') return;
    // Production (FOR-104): nothing falls back to a localhost default.
    if (!e.WEB_APP_URL || !isPublicHttpsUrl(e.WEB_APP_URL)) issue('WEB_APP_URL', 'In production WEB_APP_URL must be set to a public https URL');
    if (!e.CORS_ORIGIN || !e.CORS_ORIGIN.split(',').every((o) => isPublicHttpsUrl(o.trim())))
      issue('CORS_ORIGIN', 'In production CORS_ORIGIN must be set to public https origin(s)');
    // Behind the Pages proxy the refresh cookie is first-party: Lax is fine, Secure is not optional.
    if (e.REFRESH_COOKIE_SECURE !== true) issue('REFRESH_COOKIE_SECURE', 'In production REFRESH_COOKIE_SECURE must be set to true');
    if (!e.REFRESH_COOKIE_SAMESITE) issue('REFRESH_COOKIE_SAMESITE', 'In production REFRESH_COOKIE_SAMESITE must be set (lax recommended)');
    if (transport === 'console') issue('MAIL_TRANSPORT', 'MAIL_TRANSPORT=console is not allowed in production');
    if (!e.PROXY_SHARED_SECRET) issue('PROXY_SHARED_SECRET', 'In production PROXY_SHARED_SECRET must be set');
  })
  .transform(({ AI_PROVIDER, ...e }) => ({
    ...e,
    CORS_ORIGIN: e.CORS_ORIGIN ?? DEV_WEB_ORIGIN,
    WEB_APP_URL: e.WEB_APP_URL ?? DEV_WEB_ORIGIN,
    REFRESH_COOKIE_SECURE: e.REFRESH_COOKIE_SECURE ?? false,
    REFRESH_COOKIE_SAMESITE: e.REFRESH_COOKIE_SAMESITE ?? ('lax' as const),
    MAIL_TRANSPORT: e.MAIL_TRANSPORT ?? (e.NODE_ENV === 'production' ? ('apps-script' as const) : ('console' as const)),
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
