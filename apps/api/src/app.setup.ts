import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import type { Env } from './config/env';

/** HTTP setup shared by main.ts and e2e tests so both run the same pipeline. */
export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  app.setGlobalPrefix('api');
  // Behind Cloud Run / the Vite proxy: trust one hop so req.ip (rate limiting) is the client IP.
  (app as NestExpressApplication).set('trust proxy', 1);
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
    // Cross-site (Pages → Run): let the web read throttle backoff. Named throttlers suffix the
    // header, so refresh sends `Retry-After-refresh` (FOR-105).
    exposedHeaders: ['Retry-After', 'Retry-After-refresh'],
  });
}
