import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import type { Env } from './config/env';
import { clientIpMiddleware } from './common/http/client-ip';
import { requestLogger } from './common/http/request-logger.middleware';

/** HTTP setup shared by main.ts and e2e tests so both run the same pipeline. */
export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  app.setGlobalPrefix('api');
  // Behind Render's edge / the Vite proxy: trust one hop so req.ip is the caller's IP. Behind the
  // Pages proxy that caller is Cloudflare, so clientIpMiddleware takes the forwarded client IP, but
  // only when X-Tandem-Proxy-Secret matches PROXY_SHARED_SECRET (FOR-113).
  (app as NestExpressApplication).set('trust proxy', 1);
  app.use(clientIpMiddleware(config.get('PROXY_SHARED_SECRET', { infer: true })));
  // One JSON line per request (FOR-104). Off in tests to keep test output readable.
  if (config.get('NODE_ENV', { infer: true }) !== 'test') app.use(requestLogger());
  // FOR-99 (#44): baseline headers without a new dependency. JSON API: nothing is cacheable or
  // sniffable or frameable, and no Referer should leak ids to third parties.
  (app as NestExpressApplication).disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(cookieParser());
  app.enableCors({
    origin: config.get('CORS_ORIGIN', { infer: true }).split(',').map((o) => o.trim()),
    credentials: true,
    // Let the web read throttle backoff (also when called cross-site in dev setups). Named throttlers suffix the
    // header, so refresh sends `Retry-After-refresh` (FOR-105).
    exposedHeaders: ['Retry-After', 'Retry-After-refresh'],
  });
}
