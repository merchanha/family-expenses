import { Controller, Get, HttpCode, Post, UnauthorizedException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { requestLogger, type RequestLogLine } from './request-logger.middleware';

@Controller()
class FakeController {
  @Get('households/invites/:token')
  invite() {
    return { ok: true };
  }
  @Post('auth/login')
  @HttpCode(200)
  login() {
    throw new UnauthorizedException();
  }
  @Get('boom')
  boom() {
    throw new Error('boom');
  }
}

const apps: INestApplication[] = [];
async function makeApp(lines: string[]) {
  const mod = await Test.createTestingModule({ controllers: [FakeController] }).compile();
  const nest = mod.createNestApplication({ logger: false });
  nest.setGlobalPrefix('api');
  nest.use(requestLogger((l) => lines.push(l)));
  nest.use((req: Request, _res: Response, next: NextFunction) => {
    Object.assign(req, { auth: { userId: 'user_1' }, household: { householdId: 'hh_1' } });
    next();
  });
  await nest.init();
  apps.push(nest);
  return nest.getHttpServer();
}
afterAll(() => Promise.all(apps.map((a) => a.close())));

const flush = () => new Promise((r) => setImmediate(r));

describe('requestLogger (FOR-104)', () => {
  it('writes one JSON line with method, route pattern, status, duration and request id', async () => {
    const lines: string[] = [];
    const res = await request(await makeApp(lines)).get('/api/households/invites/secret-token-value?x=1').expect(200);
    await flush();
    expect(lines).toHaveLength(1);
    const line = JSON.parse(lines[0]) as RequestLogLine;
    expect(line).toMatchObject({
      level: 'info',
      msg: 'request',
      method: 'GET',
      route: '/api/households/invites/:token',
      status: 200,
      userId: 'user_1',
      householdId: 'hh_1',
    });
    expect(typeof line.durationMs).toBe('number');
    expect(line.requestId).toBe(res.headers['x-request-id']);
    expect(lines[0]).not.toContain('secret-token-value');
  });

  it('never logs bodies, auth headers or cookies; warns on 4xx and errors on 5xx', async () => {
    const lines: string[] = [];
    const a = await makeApp(lines);
    await request(a)
      .post('/api/auth/login')
      .set('Authorization', 'Bearer header.payload.sig')
      .set('Cookie', 'tandem_rt=refresh-secret')
      .send({ email: 'ana@test.local', password: 'hunter2-password' })
      .expect(401);
    await request(a).get('/api/boom').expect(500);
    await flush();
    expect(lines.map((l) => (JSON.parse(l) as RequestLogLine).level)).toEqual(['warn', 'error']);
    for (const s of ['header.payload.sig', 'refresh-secret', 'ana@test.local', 'hunter2-password']) {
      expect(lines.join('\n')).not.toContain(s);
    }
  });

  it('keeps a safe incoming X-Request-Id and replaces an unsafe one', async () => {
    const lines: string[] = [];
    const a = await makeApp(lines);
    const kept = await request(a).get('/api/households/invites/t').set('X-Request-Id', 'abc-123');
    const replaced = await request(a).get('/api/households/invites/t').set('X-Request-Id', 'bad id; drop <table>');
    expect(kept.headers['x-request-id']).toBe('abc-123');
    expect(replaced.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('logs unmatched routes without the raw path', async () => {
    const lines: string[] = [];
    await request(await makeApp(lines)).get('/api/nothing/here-token').expect(404);
    await flush();
    expect(JSON.parse(lines[0])).toMatchObject({ route: 'unmatched', status: 404 });
  });
});
