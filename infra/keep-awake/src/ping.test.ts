import { describe, expect, it, vi } from 'vitest';
import { livenessUrl, pingApi } from './ping';

describe('livenessUrl', () => {
  it('builds the liveness URL from the API origin', () => {
    expect(livenessUrl('https://tandem-api.onrender.com')).toBe('https://tandem-api.onrender.com/api/health/live');
    expect(livenessUrl('https://tandem-api.onrender.com/')).toBe('https://tandem-api.onrender.com/api/health/live');
  });

  it('refuses a missing, invalid or placeholder origin', () => {
    expect(livenessUrl(undefined)).toBeNull();
    expect(livenessUrl('')).toBeNull();
    expect(livenessUrl('not a url')).toBeNull();
    expect(livenessUrl('ftp://example.test')).toBeNull();
    expect(livenessUrl('https://REPLACE-ME.onrender.com')).toBeNull();
  });
});

describe('pingApi', () => {
  it('reports the status and duration of a successful ping', async () => {
    const fetchFn = vi.fn(async () => new Response('{"status":"ok"}', { status: 200 }));
    const times = [1000, 1250];
    const result = await pingApi('https://api.test/api/health/live', fetchFn, () => times.shift() ?? 0);
    expect(fetchFn).toHaveBeenCalledWith('https://api.test/api/health/live', expect.objectContaining({ method: 'GET' }));
    expect(result).toEqual({ ok: true, status: 200, durationMs: 250 });
  });

  it('reports a non-2xx answer as not ok', async () => {
    const result = await pingApi('https://api.test/api/health/live', async () => new Response('', { status: 503 }));
    expect(result).toMatchObject({ ok: false, status: 503 });
  });

  it('reports a network error or timeout without throwing', async () => {
    const result = await pingApi('https://api.test/api/health/live', async () => {
      throw new DOMException('timed out', 'TimeoutError');
    });
    expect(result).toMatchObject({ ok: false, status: null, error: 'TimeoutError' });
  });
});
