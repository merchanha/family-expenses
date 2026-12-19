/**
 * Pure request/response mapping for the `/api/*` Pages Function (FOR-147).
 *
 * The browser talks only to the Pages origin. This proxy forwards `/api/*` to the Render API so the
 * refresh cookie stays first-party. Kept free of Pages types so it is unit-testable in Node.
 * No exported `onRequest*` here, so Pages never turns this file into a route.
 */

export interface ProxyEnv {
  /** Render API origin, e.g. `https://<service>.onrender.com`. Any path in it is ignored. */
  API_ORIGIN?: string;
  /** Shared with the API: the API trusts `CF-Connecting-IP` only when this header matches. */
  PROXY_SHARED_SECRET?: string;
}

export const PROXY_SECRET_HEADER = 'X-Tandem-Proxy-Secret';
export const CLIENT_IP_HEADER = 'CF-Connecting-IP';
/**
 * Our own copy of the visitor IP. Render sits behind Cloudflare too, which may overwrite
 * CF-Connecting-IP on this subrequest; the API prefers this header (trusted only with the secret).
 */
export const TANDEM_CLIENT_IP_HEADER = 'X-Tandem-Client-IP';

/**
 * Request headers forwarded unchanged. An allowlist: everything else (hop-by-hop headers, Host,
 * client-sent X-Forwarded-*, a spoofed proxy secret or X-Tandem-Client-IP) is dropped. `Origin` is
 * kept so API CORS works.
 */
const FORWARDED_REQUEST_HEADERS = [
  'authorization',
  'cookie',
  'x-requested-with',
  'content-type',
  'accept',
  'accept-language',
  'origin',
] as const;

/** Hop-by-hop (RFC 9110 §7.6.1) and framing headers that must not be copied onto our response. */
const HOP_BY_HOP_RESPONSE_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

/** Returns the origin of a valid http(s) URL, or `null`. */
export function parseApiOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

/** Same path (including the `/api` prefix) and query, on the API origin. */
export function buildUpstreamUrl(requestUrl: string, apiOrigin: string): string {
  const incoming = new URL(requestUrl);
  return `${apiOrigin}${incoming.pathname}${incoming.search}`;
}

export function buildUpstreamHeaders(incoming: Headers, env: ProxyEnv): Headers {
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = incoming.get(name);
    if (value !== null) headers.set(name, value);
  }
  // Set by Cloudflare's edge on the incoming request; clients cannot override it there.
  const clientIp = incoming.get(CLIENT_IP_HEADER);
  if (clientIp) {
    headers.set(CLIENT_IP_HEADER, clientIp);
    headers.set(TANDEM_CLIENT_IP_HEADER, clientIp);
  }
  if (env.PROXY_SHARED_SECRET) headers.set(PROXY_SECRET_HEADER, env.PROXY_SHARED_SECRET);
  return headers;
}

export function hasRequestBody(method: string): boolean {
  return method !== 'GET' && method !== 'HEAD';
}

/** Upstream headers minus hop-by-hop ones, with every `Set-Cookie` kept as its own header. */
export function buildResponseHeaders(upstream: Headers): Headers {
  const headers = new Headers();
  upstream.forEach((value, name) => {
    if (name === 'set-cookie' || HOP_BY_HOP_RESPONSE_HEADERS.has(name)) return;
    headers.append(name, value);
  });
  for (const cookie of upstream.getSetCookie()) headers.append('set-cookie', cookie);
  return headers;
}

/** NestJS-shaped error body, so the web's ApiError handling treats it like any API error. */
export function proxyErrorResponse(statusCode: 500 | 502, message: string): Response {
  return new Response(JSON.stringify({ statusCode, message }), {
    status: statusCode,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/** The whole proxy, with `fetch` injected so tests can run it without workerd. */
export async function proxyRequest(
  request: Request,
  env: ProxyEnv,
  fetchUpstream: (input: string, init: RequestInit) => Promise<Response>,
): Promise<Response> {
  const apiOrigin = parseApiOrigin(env.API_ORIGIN);
  if (!apiOrigin) {
    console.error('api proxy: API_ORIGIN is missing or invalid');
    return proxyErrorResponse(500, 'API proxy is not configured');
  }

  let upstream: Response;
  try {
    upstream = await fetchUpstream(buildUpstreamUrl(request.url, apiOrigin), {
      method: request.method,
      headers: buildUpstreamHeaders(request.headers, env),
      // Buffered: API bodies are small JSON, and a known length avoids chunked uploads upstream.
      body: hasRequestBody(request.method) ? await request.arrayBuffer() : undefined,
      // Pass redirects to the browser instead of following them here.
      redirect: 'manual',
    });
  } catch (error) {
    console.error('api proxy: upstream fetch failed', error instanceof Error ? error.name : 'unknown');
    return proxyErrorResponse(502, 'Bad Gateway');
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: buildResponseHeaders(upstream.headers),
  });
}
