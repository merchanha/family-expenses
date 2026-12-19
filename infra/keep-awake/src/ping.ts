/** Pure helpers for the keep-awake Worker. Kept out of index.ts: workerd treats every named export of
 * the entry module as an entrypoint. */
export const LIVENESS_PATH = '/api/health/live';
/** Generous: a sleeping Render service can take about a minute to answer. */
const TIMEOUT_MS = 90_000;

export interface PingResult {
  ok: boolean;
  status: number | null;
  durationMs: number;
  error?: string;
}

/** Returns the liveness URL, or `null` when API_ORIGIN is missing, invalid or still the placeholder. */
export function livenessUrl(apiOrigin: string | undefined): string | null {
  if (!apiOrigin || apiOrigin.includes('REPLACE-ME')) return null;
  try {
    const url = new URL(apiOrigin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? `${url.origin}${LIVENESS_PATH}` : null;
  } catch {
    return null;
  }
}

export async function pingApi(
  url: string,
  fetchFn: (input: string, init: RequestInit) => Promise<Response>,
  now: () => number = Date.now,
): Promise<PingResult> {
  const started = now();
  try {
    const response = await fetchFn(url, {
      method: 'GET',
      headers: { 'user-agent': 'tandem-keep-awake' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Drain the body so the connection is released.
    await response.arrayBuffer();
    return { ok: response.ok, status: response.status, durationMs: now() - started };
  } catch (error) {
    return {
      ok: false,
      status: null,
      durationMs: now() - started,
      error: error instanceof Error ? error.name : 'unknown',
    };
  }
}
