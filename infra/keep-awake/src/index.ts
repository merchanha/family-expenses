/**
 * Keep-awake cron Worker (FOR-150, roadmap decision #81).
 *
 * Render's free web service sleeps after 15 idle minutes and takes about a minute to wake. This
 * Worker calls the API's liveness endpoint every 10 minutes (see wrangler.toml). The endpoint never
 * touches the database, so Neon can still scale to zero.
 */

import { livenessUrl, pingApi } from './ping';

export interface Env {
  /** Render API origin, e.g. `https://<service>.onrender.com`. Set in wrangler.toml [vars]. */
  API_ORIGIN?: string;
}

export default {
  async scheduled(controller, env) {
    const url = livenessUrl(env.API_ORIGIN);
    if (!url) {
      console.error('keep-awake: API_ORIGIN is missing, invalid or still the placeholder; skipping');
      return;
    }
    const result = await pingApi(url, (input, init) => fetch(input, init));
    console.log(JSON.stringify({ event: 'keep-awake', cron: controller.cron, ...result }));
    // Throwing marks the cron run as failed in the Cloudflare dashboard.
    if (!result.ok) throw new Error(`keep-awake: liveness check failed (${result.status ?? result.error})`);
  },
} satisfies ExportedHandler<Env>;
