# Deploying the web app to Cloudflare Pages

The web app is a static SPA on **Cloudflare Pages**. A **Pages Function** forwards `/api/*` to the API on Render, so the browser sees one origin and the refresh cookie stays first-party (roadmap decisions #78–#80). Everything here uses free plans and needs no credit card.

The owner creates the Cloudflare account, the Pages project and the secret. Nothing secret goes into the repo or into any `VITE_*` variable.

## What's in the repo

| Path | Purpose |
|---|---|
| `functions/api/[[path]].ts` | Pages Function: `/api/*` → `${API_ORIGIN}/api/*` |
| `functions/_lib/proxy.ts` | Request/response mapping (unit-tested in `proxy.test.ts`) |
| `public/_routes.json` | Runs the Function **only** for `/api/*`. Static files are served without it and don't count against the 100k requests/day Workers limit |
| `public/_headers` | Security headers for static responses: CSP, HSTS, nosniff, Referrer-Policy, Permissions-Policy, `frame-ancestors 'none'` |

## Setup order (first time)

The Pages URL and the Render URL depend on each other, so follow this order. The root [README](../../README.md#deploy) has the full sequence, including Neon, the mail relay and Render.

1. **Merge the P9 work to `main` first, with CI green.** Pages builds `main`, and Render's Blueprint reads `render.yaml` from `main`. Until the merge, the deploy files exist only on the P9 branch.
2. **Create the Pages project** (settings below) and let the first build run. It deploys with no Function variables yet: the site loads, and `/api/*` answers `500 API proxy is not configured`. That's expected.
3. **Copy the project's real URL.** It's shown on the project page (**Workers & Pages → your project**) as `https://<something>.pages.dev`. **Don't assume it equals the project name:** if that subdomain is taken, Cloudflare picks a different one. Use the exact origin from the dashboard, with no trailing slash.
4. **Create the Render service** (README) and set `WEB_APP_URL` and `CORS_ORIGIN` to the URL from step 3. If you created Render first with a guessed URL, compare it now and fix both variables on Render if they differ. A wrong value breaks invite and reset links.
5. **Set the Function variables** on Pages (below): `API_ORIGIN` is the Render service URL, and `PROXY_SHARED_SECRET` is the same value as on Render.
6. **Redeploy Pages** so the variables take effect: **Deployments → latest production deployment → ⋯ → Retry deployment**, or push a commit to `main`.
7. **Check:** open the Pages URL, sign up, reload the page (you stay signed in), and open `/api/health` (`"db":"up"`).

## Pages project settings

Create the project with **Workers & Pages → Create → Pages → Connect to Git**, then pick this repository.

| Setting | Value |
|---|---|
| Production branch | `main` |
| Framework preset | None |
| Root directory | `apps/web` |
| Build command | `cd ../.. && pnpm install --frozen-lockfile && pnpm --filter @tandem/shared build && pnpm --filter @tandem/web build` |
| Build output directory | `dist` (relative to the root directory, so `apps/web/dist`) |

**Why the root directory must be `apps/web`:** Pages looks for the `functions/` folder at the top of the root directory, not in the build output. With the root directory set to the repository root, Pages wouldn't find `apps/web/functions/`, and `/api/*` would fall through to the SPA. Keep the root at `apps/web` and let the build command `cd` to the repository root for the pnpm workspace install.

### Build environment variables (Production and Preview)

| Variable | Value | Why |
|---|---|---|
| `NODE_VERSION` | `22` | Same major as CI. Wrangler 4 needs Node ≥ 22.19, and `22` resolves to the latest 22.x |
| `PNPM_VERSION` | `9.15.0` | Matches `packageManager` in the root `package.json` |
| `SKIP_DEPENDENCY_INSTALL` | `1` | See below |

**Dependency install (check the first build log).** Before the build command, Pages normally runs its own install in the root directory. `apps/web` has no lockfile of its own, and its `package.json` uses `workspace:*`, which npm can't install. That automatic step may fail or pick the wrong package manager. `SKIP_DEPENDENCY_INSTALL=1` turns it off; the build command already runs `pnpm install --frozen-lockfile` for the whole workspace.

In the first build log, confirm the Node and pnpm versions, and confirm that the install happens inside the build command. If the build fails with `pnpm: command not found`, start the build command with `npm install -g pnpm@9.15.0 && ` and retry.

### Function variables (Settings → Variables and Secrets)

| Name | Type | Value |
|---|---|---|
| `API_ORIGIN` | Plaintext | The Render API origin, for example `https://<service>.onrender.com`. Use the origin only, with no `/api` and no trailing slash |
| `PROXY_SHARED_SECRET` | **Secret** | Random, at least 32 characters, and the **same value** as `PROXY_SHARED_SECRET` on Render. Generate one with `openssl rand -hex 32` |

Set both for **Production** and **Preview**. A change takes effect on the next deployment (setup step 6).

### API settings that must match (Render)

* `CORS_ORIGIN` is the Pages origin from setup step 3. The proxy forwards the browser's `Origin`.
* `WEB_APP_URL` is the same origin, used in invite and reset links.
* `REFRESH_COOKIE_SECURE=true` and `REFRESH_COOKIE_SAMESITE=lax` (decision #79).

Preview deployments use another origin (`https://<hash>.<project>.pages.dev`). Requests from that origin still reach the API through the proxy, but invite and reset links point to production.

## How the proxy works

* **Request:** keeps the method, path, query and body. It forwards only `Authorization`, `Cookie`, `X-Requested-With`, `Content-Type`, `Accept`, `Accept-Language` and `Origin`. Every other header is dropped, including hop-by-hop headers and any `X-Forwarded-*`, `X-Tandem-Proxy-Secret` or `X-Tandem-Client-IP` sent by the client.
* **Client IP:** copies the visitor IP from the incoming `CF-Connecting-IP` (set by Cloudflare's edge) into both `CF-Connecting-IP` and `X-Tandem-Client-IP`, and adds `X-Tandem-Proxy-Secret`. Render is also behind Cloudflare, which may overwrite `CF-Connecting-IP` on the way, so the API prefers `X-Tandem-Client-IP`. It trusts either one for rate limits only when the secret matches (decision #80). A client-sent `X-Tandem-Client-IP` is dropped.
* **Response:** returns the status, the body and every `Set-Cookie` unchanged, without hop-by-hop headers. Redirects are passed to the browser, not followed.
* **Errors:**
  * If the API can't be reached, the proxy returns `502 {"statusCode":502,"message":"Bad Gateway"}`.
  * If `API_ORIGIN` is missing or invalid, it returns `500 {"statusCode":500,"message":"API proxy is not configured"}`.
* **SPA routing:** the build has no `404.html`, so Pages serves `index.html` for unknown paths and deep links like `/transactions` and the invite link `/join?token=…` load the app. A Function route takes precedence over static files, and `_routes.json` sends only `/api/*` to it, so the SPA fallback never catches API calls. The bare path `/api` (no trailing segment) isn't routed to the API, which has nothing there.

## Content Security Policy notes

* `script-src 'self'`: the build has no inline scripts.
* `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`:
  * Radix dialogs and sheets (`react-remove-scroll-bar`) inject `<style>` elements at runtime, and a static site can't use nonces.
  * Google Fonts CSS is linked from `index.html`.
* `font-src 'self' https://fonts.gstatic.com`, `img-src 'self' data:`, `connect-src 'self'`: every API call goes to the same origin.
* `_headers` applies only to static responses. API responses carry the API's own headers.

If you add a third-party script, font or image host, update the CSP in `public/_headers`.

## Check it locally before deploying

```bash
pnpm --filter @tandem/shared build && pnpm --filter @tandem/web build
pnpm dev:api                                  # API on :3001 (start it with CORS_ORIGIN=http://localhost:8788)
pnpm --filter @tandem/web preview:pages       # dist + Functions + _headers on http://localhost:8788
```

Wrangler 4 needs Node ≥ 22.19. With an older local Node, run it through Volta, for example `volta run --node 22 pnpm --filter @tandem/web preview:pages`. To test the IP forwarding locally, put the secret in `apps/web/.dev.vars` (one `PROXY_SHARED_SECRET=<local value>` line). `wrangler pages dev` reads that file, and `.gitignore` ignores it. Avoid `--binding PROXY_SHARED_SECRET=…`: it leaves the value in your shell history and in the process list.

## Keep-awake

The free Render service sleeps when idle. The cron Worker in `infra/keep-awake/` keeps it awake; see its README.
