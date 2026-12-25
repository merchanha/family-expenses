import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AuthenticatedRequestState } from '../auth/auth-context';

export const REQUEST_ID_HEADER = 'x-request-id';
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

export interface RequestLogLine {
  level: 'info' | 'warn' | 'error';
  msg: 'request';
  requestId: string;
  method: string;
  route: string;
  status: number;
  durationMs: number;
  userId?: string;
  householdId?: string;
}

/**
 * FOR-104: one JSON line per request on stdout (Render's log stream). Logs the route pattern
 * (`/api/households/invites/:token`), never the raw path, so tokens in URLs never reach the logs.
 * Never logs bodies, query strings, headers, cookies or tokens.
 */
export function requestLogger(write: (line: string) => void = (line) => process.stdout.write(`${line}\n`)) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const started = process.hrtime.bigint();
    const incoming = req.headers[REQUEST_ID_HEADER];
    const requestId = typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Request-Id', requestId);
    res.on('close', () => {
      // 499: the client went away before the response finished.
      const status = res.writableFinished ? res.statusCode : 499;
      const state = req as Request & AuthenticatedRequestState;
      const line: RequestLogLine = {
        level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
        msg: 'request',
        requestId,
        method: req.method,
        route: req.route?.path ? `${req.baseUrl ?? ''}${String(req.route.path)}` : 'unmatched',
        status,
        durationMs: Math.round(Number(process.hrtime.bigint() - started) / 1e5) / 10,
      };
      if (state.auth?.userId) line.userId = state.auth.userId;
      if (state.household?.householdId) line.householdId = state.household.householdId;
      write(JSON.stringify(line));
    });
    next();
  };
}
