import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextFunction, Request, Response } from 'express';

/** Header the Cloudflare Pages proxy sets to PROXY_SHARED_SECRET (agreed with FE, P9). */
export const PROXY_SECRET_HEADER = 'x-tandem-proxy-secret';
/** Client IP headers, read only from a proxy that proved the secret. First valid one wins. */
export const CLIENT_IP_HEADERS = ['x-tandem-client-ip', 'cf-connecting-ip'] as const;

export interface ClientIpRequest extends Request {
  /** The caller's IP for rate limiting: the proxied client IP when trusted, else req.ip. */
  clientIp?: string;
}

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Timing-safe comparison (hashing first makes the lengths equal). */
export function proxySecretMatches(received: unknown, expected: string | undefined): boolean {
  if (!expected || typeof received !== 'string' || received.length === 0) return false;
  return timingSafeEqual(digest(received), digest(expected));
}

/**
 * FOR-113: behind the Pages proxy every request comes from a Cloudflare IP, so all users would
 * share one rate-limit bucket. Trust the forwarded client IP only when the proxy secret matches;
 * anyone calling the API directly can't spoof it.
 */
export function resolveClientIp(req: Request, proxySecret: string | undefined): string | undefined {
  if (proxySecretMatches(req.headers[PROXY_SECRET_HEADER], proxySecret)) {
    for (const name of CLIENT_IP_HEADERS) {
      const value = req.headers[name];
      const ip = typeof value === 'string' ? value.trim() : '';
      if (isIP(ip)) return ip;
    }
  }
  return req.ip;
}

export function clientIpMiddleware(proxySecret: string | undefined) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    (req as ClientIpRequest).clientIp = resolveClientIp(req, proxySecret);
    next();
  };
}
