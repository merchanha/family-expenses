# Keep-awake cron Worker

A free Cloudflare Worker that calls `GET /api/health/live` on the Render API **every 10 minutes**, so the free Render service never sleeps (roadmap decision #81). The liveness endpoint doesn't touch the database, so Neon still scales to zero.

It costs nothing:

* A service that runs all month uses at most 744 hours, under Render's 750 free instance hours.
* About 4,300 pings a month are far below the Workers free limit of 100k requests a day.

## Files

| File | Purpose |
|---|---|
| `src/index.ts` | `scheduled` handler: pings, logs `{ ok, status, durationMs }`, and fails the run when the API doesn't answer 2xx |
| `src/ping.ts` | Pure helpers (unit-tested in `ping.test.ts`) |
| `wrangler.toml` | Cron `*/10 * * * *`, `API_ORIGIN` variable (placeholder), no `workers.dev` URL, logs enabled |

The package is part of the pnpm workspace, so `pnpm -r build` type-checks it and `pnpm -r test` tests it.

## Deploy

The owner runs these commands with their own Cloudflare account, after the API is live on Render.

Wrangler 4 needs **Node ≥ 22.19** (check with `node -v`). With an older Node, prefix each `pnpm` command with Volta, for example `volta run --node 22 pnpm run deploy`, or upgrade Node.

1. In `wrangler.toml`, replace `API_ORIGIN = "https://REPLACE-ME.onrender.com"` with the Render API origin: no path and no trailing slash. It's the public API URL, not a secret. While the placeholder is there, the Worker skips the ping and logs an error.
2. Sign in and deploy:

   ```bash
   cd infra/keep-awake
   pnpm exec wrangler login
   pnpm run deploy
   ```

3. In the Cloudflare dashboard, open **Workers & Pages → tandem-keep-awake**:
   * **Settings → Triggers** shows the cron.
   * **Logs** shows each run, for example `{"event":"keep-awake","ok":true,"status":200,...}`. A failed ping shows as an error.

### Try it locally

(With Node older than 22.19, use `volta run --node 22 pnpm exec wrangler …`.)

```bash
cd infra/keep-awake
pnpm exec wrangler dev --test-scheduled --var API_ORIGIN:http://localhost:3001
curl "http://localhost:8787/__scheduled?cron=*/10+*+*+*+*"
```

## Turn it off

Use any of these:

* **Pause:** in the dashboard, open **Settings → Triggers** and delete the cron trigger. Or set `crons = []` in `wrangler.toml` and run `pnpm run deploy`.
* **Remove:** `pnpm exec wrangler delete` (from `infra/keep-awake`).

Without the Worker the API still works, but the first request after 15 idle minutes waits about a minute while Render wakes it.
