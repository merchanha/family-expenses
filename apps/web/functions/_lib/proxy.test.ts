import { describe, expect, it, vi } from 'vitest';
import {
  buildResponseHeaders,
  buildUpstreamHeaders,
  buildUpstreamUrl,
  parseApiOrigin,
  proxyRequest,
  type ProxyEnv,
} from './proxy';

const ENV: ProxyEnv = { API_ORIGIN: 'https://api.example.test', PROXY_SHARED_SECRET: 'test-secret' };

describe('parseApiOrigin', () => {
  it('keeps only the origin of an http(s) URL', () => {
    expect(parseApiOrigin('https://api.example.test/')).toBe('https://api.example.test');
    expect(parseApiOrigin('https://api.example.test/api')).toBe('https://api.example.test');
    expect(parseApiOrigin('http://localhost:3001')).toBe('http://localhost:3001');
  });

  it('rejects missing, malformed or non-http values', () => {
    expect(parseApiOrigin(undefined)).toBeNull();
    expect(parseApiOrigin('')).toBeNull();
    expect(parseApiOrigin('api.example.test')).toBeNull();
    expect(parseApiOrigin('ftp://api.example.test')).toBeNull();
  });
});

describe('buildUpstreamUrl', () => {
  it('keeps the /api path and the query string', () => {
    expect(
      buildUpstreamUrl('https://app.pages.dev/api/transactions?year=2026&month=12', 'https://api.example.test'),
    ).toBe('https://api.example.test/api/transactions?year=2026&month=12');
  });
});

describe('buildUpstreamHeaders', () => {
  it('forwards the allowlisted headers and adds the client IP and proxy secret', () => {
    const incoming = new Headers({
      Authorization: 'Bearer abc',
      Cookie: 'tandem_rt=xyz',
      'X-Requested-With': 'tandem',
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Accept-Language': 'es-AR',
      Origin: 'https://app.pages.dev',
      'CF-Connecting-IP': '203.0.113.7',
    });
    const headers = buildUpstreamHeaders(incoming, ENV);
    expect(Object.fromEntries(headers)).toEqual({
      authorization: 'Bearer abc',
      cookie: 'tandem_rt=xyz',
      'x-requested-with': 'tandem',
      'content-type': 'application/json',
      accept: 'application/json',
      'accept-language': 'es-AR',
      origin: 'https://app.pages.dev',
      'cf-connecting-ip': '203.0.113.7',
      'x-tandem-client-ip': '203.0.113.7',
      'x-tandem-proxy-secret': 'test-secret',
    });
  });

  it('drops hop-by-hop, forwarding and spoofed secret headers from the client', () => {
    const incoming = new Headers({
      Connection: 'keep-alive',
      'Keep-Alive': 'timeout=5',
      Upgrade: 'websocket',
      Host: 'app.pages.dev',
      'X-Forwarded-For': '10.0.0.1',
      'X-Real-IP': '10.0.0.1',
      'X-Tandem-Proxy-Secret': 'guessed',
      'X-Tandem-Client-IP': '10.0.0.2',
    });
    const headers = buildUpstreamHeaders(incoming, { API_ORIGIN: ENV.API_ORIGIN });
    expect([...headers.keys()]).toEqual([]);
  });

  it('replaces a client-sent X-Tandem-Client-IP with the edge-set CF-Connecting-IP', () => {
    const headers = buildUpstreamHeaders(
      new Headers({ 'CF-Connecting-IP': '203.0.113.9', 'X-Tandem-Client-IP': '10.0.0.2' }),
      ENV,
    );
    expect(headers.get('x-tandem-client-ip')).toBe('203.0.113.9');
  });
});

describe('buildResponseHeaders', () => {
  it('keeps every Set-Cookie separately and strips hop-by-hop headers', () => {
    const upstream = new Headers();
    upstream.append('Set-Cookie', 'tandem_rt=new; Path=/api/auth; HttpOnly; Secure; SameSite=Lax');
    upstream.append('Set-Cookie', 'other=1; Path=/');
    upstream.set('Content-Type', 'application/json');
    upstream.set('Retry-After', '30');
    upstream.set('Connection', 'close');
    upstream.set('Transfer-Encoding', 'chunked');

    const headers = buildResponseHeaders(upstream);
    expect(headers.getSetCookie()).toEqual([
      'tandem_rt=new; Path=/api/auth; HttpOnly; Secure; SameSite=Lax',
      'other=1; Path=/',
    ]);
    expect(headers.get('content-type')).toBe('application/json');
    expect(headers.get('retry-after')).toBe('30');
    expect(headers.has('connection')).toBe(false);
    expect(headers.has('transfer-encoding')).toBe(false);
  });
});

describe('proxyRequest', () => {
  it('forwards method, URL, headers and body, and returns status, body and cookies unchanged', async () => {
    const upstreamHeaders = new Headers({ 'Content-Type': 'application/json' });
    upstreamHeaders.append('Set-Cookie', 'tandem_rt=rotated; Path=/api/auth; HttpOnly');
    const fetchUpstream = vi.fn(async () =>
      new Response('{"accessToken":"t"}', { status: 201, headers: upstreamHeaders }),
    );
    const request = new Request('https://app.pages.dev/api/auth/sign-in?x=1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.4' },
      body: '{"email":"a@example.test"}',
    });

    const response = await proxyRequest(request, ENV, fetchUpstream);

    expect(fetchUpstream).toHaveBeenCalledTimes(1);
    const [url, init] = fetchUpstream.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.example.test/api/auth/sign-in?x=1');
    expect(init.method).toBe('POST');
    expect(init.redirect).toBe('manual');
    expect(new TextDecoder().decode(init.body as ArrayBuffer)).toBe('{"email":"a@example.test"}');
    const sent = init.headers as Headers;
    expect(sent.get('cf-connecting-ip')).toBe('198.51.100.4');
    expect(sent.get('x-tandem-client-ip')).toBe('198.51.100.4');
    expect(sent.get('x-tandem-proxy-secret')).toBe('test-secret');

    expect(response.status).toBe(201);
    expect(await response.text()).toBe('{"accessToken":"t"}');
    expect(response.headers.getSetCookie()).toEqual(['tandem_rt=rotated; Path=/api/auth; HttpOnly']);
  });

  it('sends no body for GET', async () => {
    const fetchUpstream = vi.fn(async () => new Response(null, { status: 204 }));
    await proxyRequest(new Request('https://app.pages.dev/api/health'), ENV, fetchUpstream);
    const [, init] = fetchUpstream.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.body).toBeUndefined();
  });

  it('passes API errors through untouched', async () => {
    const fetchUpstream = vi.fn(async () =>
      new Response('{"statusCode":401,"message":"Unauthorized"}', { status: 401 }),
    );
    const response = await proxyRequest(new Request('https://app.pages.dev/api/households/me'), ENV, fetchUpstream);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ statusCode: 401, message: 'Unauthorized' });
  });

  it('returns a 502 JSON error when the API cannot be reached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetchUpstream = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const response = await proxyRequest(new Request('https://app.pages.dev/api/health'), ENV, fetchUpstream);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ statusCode: 502, message: 'Bad Gateway' });
  });

  it('returns a 500 JSON error without calling upstream when API_ORIGIN is missing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetchUpstream = vi.fn();
    const response = await proxyRequest(new Request('https://app.pages.dev/api/health'), {}, fetchUpstream);
    expect(fetchUpstream).not.toHaveBeenCalled();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ statusCode: 500, message: 'API proxy is not configured' });
  });
});
