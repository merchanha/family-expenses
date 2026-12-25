# Tandem Expenses (Tandem Finance)

A shared personal-finance app for **two people running one household**. Both partners record income and expenses with attribution (who created it, who paid). They also manage categories and monthly budgets, compare months, get alerts, and track shared savings goals. AI Insights come later and only suggest; they never change data.

Simple, correct and usable. It is a personal app for a couple, not an enterprise platform.

## Tech stack

| | |
|---|---|
| **Web** (`apps/web`) | React 19 · Vite · TypeScript · Tailwind CSS v4 · shadcn/ui · TanStack Query · React Router · React Hook Form + Zod · Vitest |
| **API** (`apps/api`) | NestJS · Prisma · PostgreSQL · own email/password JWT auth · Zod · Jest |
| **Shared** (`packages/shared`) | `@tandem/shared`: Zod API contract, enums, constants |
| **Hosting** (free tier, no card) | Web on Cloudflare Pages (proxies `/api`) · API on Render (Docker) · PostgreSQL on Neon · email via a Google Apps Script relay |

Money is stored as `NUMERIC(14,2)` and sent as decimal strings. The API is the source of truth for every financial calculation.

## Repository structure

```text
apps/api          NestJS backend (modular monolith)
apps/web          React SPA
packages/shared   Shared Zod contract (@tandem/shared)
design/           Google Stitch screens + design system (DESIGN.md)
docs/             Product overview, business rules, roadmap
```

## Documentation

- [Product overview](docs/PRODUCT_OVERVIEW.md)
- [Business rules](docs/BUSINESS_RULES.md)
- [Development roadmap and decisions](docs/DEVELOPMENT_ROADMAP.md)
- [Design system](design/tandem_finance/DESIGN.md)
- Development guidelines: [`CLAUDE.md`](CLAUDE.md), [`apps/api/CLAUDE.md`](apps/api/CLAUDE.md), [`apps/web/CLAUDE.md`](apps/web/CLAUDE.md)

## Run locally

Requirements: Node 22, pnpm 9 and Docker.

```bash
pnpm install                                   # also runs prisma generate
pnpm db:up                                     # PostgreSQL 16 on localhost:5433
pnpm --filter @tandem/shared build
cp apps/api/.env.example apps/api/.env         # first time only
pnpm --filter @tandem/api exec prisma migrate deploy
pnpm --filter @tandem/api db:seed              # dev-only demo household + default categories
pnpm dev:api                                   # http://localhost:3001/api/health
pnpm dev:web                                   # http://localhost:5173 (proxies /api → 3001)
```

Tests: `pnpm -r test`. API e2e tests (need Postgres running): `pnpm --filter @tandem/api test:e2e`.

## Deploy

Production runs on free tiers with no credit card anywhere:

```text
Browser ──▶ Cloudflare Pages (web + /api proxy) ──▶ Render free web service (API, Docker) ──▶ Neon Postgres
                                                     └──▶ Google Apps Script relay ──▶ Gmail (invite / reset emails)
```

The browser only talks to the Pages site, so the refresh cookie is first-party. The web side
(Pages project, proxy, keep-awake Worker) is documented in [`apps/web/DEPLOY.md`](apps/web/DEPLOY.md).
This section covers the API.

### One-time setup

You create every account and every secret yourself. Never commit a secret or paste it into an
issue or chat. Generate random secrets with `openssl rand -hex 32`.

0. **Merge the P9 work to `main`, with CI green.** Pages builds `main`, and the Render Blueprint
   reads `render.yaml` from `main`. Do this before steps 3 and 4.
1. **Neon** (<https://neon.tech>, free plan, no card).
   1. Create a project. Pick the region **AWS US East 1 (N. Virginia)**, next to Render's `virginia`
      region in [`render.yaml`](render.yaml). (If you pick another Neon region, change `region:` in
      `render.yaml` *before* step 4; Render can't move a service later.)
   2. On the project dashboard, **Connect** shows the connection string. Copy two versions:
      - **Pooled** (*Connection pooling* on; the host contains `-pooler`) → this is `DATABASE_URL`.
        Append `&pgbouncer=true&connect_timeout=15`.
      - **Direct** (*Connection pooling* off) → this is `DIRECT_URL`. Append `&connect_timeout=15`.

      Both must keep `sslmode=require`. `connect_timeout=15` gives Neon time to wake up after it
      scales to zero (5 minutes idle). Example shapes (placeholders):
      ```text
      DATABASE_URL=postgresql://<user>:<password>@<endpoint>-pooler.<region>.aws.neon.tech/<db>?sslmode=require&pgbouncer=true&connect_timeout=15
      DIRECT_URL=postgresql://<user>:<password>@<endpoint>.<region>.aws.neon.tech/<db>?sslmode=require&connect_timeout=15
      ```
2. **Mail relay.** Follow [`infra/mail-relay/README.md`](infra/mail-relay/README.md). You end up
   with `MAIL_RELAY_URL` and `MAIL_RELAY_TOKEN`.
3. **Cloudflare Pages, first pass.** Create the Pages project as described in
   [`apps/web/DEPLOY.md`](apps/web/DEPLOY.md) (setup steps 2–3) and let the first build finish.
   Copy the project's **real** URL from the dashboard. It's `https://<something>.pages.dev`, and
   it may differ from the project name if that subdomain was taken. You need it for
   `WEB_APP_URL` and `CORS_ORIGIN` in step 4.
4. **Render** (<https://render.com>, sign up with GitHub, no card).
   1. **New ▸ Blueprint**, pick this repository. Render reads [`render.yaml`](render.yaml) and
      proposes one free web service, `tandem-api`.
   2. Render asks for every value marked `sync: false`:

      | Variable | Value |
      |---|---|
      | `DATABASE_URL` | Neon pooled URL (step 1) |
      | `DIRECT_URL` | Neon direct URL (step 1) |
      | `WEB_APP_URL` | The Pages URL, for example `https://<project>.pages.dev` (no trailing slash) |
      | `CORS_ORIGIN` | Same value as `WEB_APP_URL` |
      | `MAIL_RELAY_URL` | From step 2 |
      | `MAIL_RELAY_TOKEN` | From step 2 |
      | `PROXY_SHARED_SECRET` | A new random secret; put the **same value** in the Pages project (`apps/web/DEPLOY.md`) |

      Use the exact Pages URL from step 3. If you set a guessed URL earlier, compare it with the
      dashboard and fix both variables if they differ: a wrong value breaks invite and reset
      links.
   3. **Apply.** The first deploy builds the image, runs every migration against Neon and starts the
      API. Check `https://<service>.onrender.com/api/health/live` (no database) and
      `https://<service>.onrender.com/api/health` (`"db":"up"`).
5. **Cloudflare Pages, second pass.** Set `API_ORIGIN` (the Render service URL) and
   `PROXY_SHARED_SECRET` in the Pages project, then redeploy it (`apps/web/DEPLOY.md`, setup
   steps 5–6). Optionally deploy the keep-awake Worker ([`infra/keep-awake/README.md`](infra/keep-awake/README.md)).
6. **Check:** sign up at the Pages URL, invite your partner and use *Forgot password* once to
   confirm emails arrive.

The API refuses to start in production when a required variable is missing or still points at
localhost; the Render log names the variable.

### How a deploy works

- A merge to `main` runs CI (`.github/workflows/ci.yml`). Render's `autoDeployTrigger: checksPass`
  deploys that commit **only if every GitHub check passed**; a red CI run deploys nothing
  ([Render docs](https://render.com/docs/deploys)). Commits that touch nothing the API uses are
  skipped by `buildFilter`.
- The container start command runs `prisma migrate deploy` (over `DIRECT_URL`) and then starts the
  API. Render's free plan has no pre-deploy command, so migrations run here. If a migration fails,
  the container exits, the new version never becomes healthy, and the previous version keeps
  serving.
- Render checks `GET /api/health/live`, which doesn't touch the database, so Neon can still
  scale to zero.
- Add `[skip render]` to a commit message to skip deploying that commit.

### Redeploy

Render dashboard ▸ `tandem-api` ▸ **Manual Deploy ▸ Deploy latest commit**. Use **Clear build
cache & deploy** if a build behaves oddly. Changing an environment variable also redeploys.

### Roll back

Render dashboard ▸ `tandem-api` ▸ **Deploys** ▸ **Rollback** on the last good deploy
([Render docs](https://render.com/docs/rollbacks)). This reuses that deploy's image, so it's fast.

- A dashboard rollback **turns auto-deploy off**. Fix the problem on `main`, then turn it back on
  in **Settings ▸ Build & Deploy**.
- Rollbacks don't undo database migrations. Migrations are forward-only, so write them to be
  additive (new tables and nullable columns first, removals in a later release) so the previous
  version still works on the newer schema. To undo a migration, write a new one.

### Production environment variables (API)

Set on Render. "Blueprint" means `render.yaml` sets it; "Secret" means you enter it in the dashboard.

| Variable | Required | Source | Notes |
|---|---|---|---|
| `NODE_ENV` | yes | Blueprint | `production` |
| `PORT` | — | Render | Injected by Render (10000); the API listens on it |
| `DATABASE_URL` | yes | Secret | Neon **pooled** URL, `sslmode=require` |
| `DIRECT_URL` | yes | Secret | Neon **direct** URL, used only by `prisma migrate deploy` |
| `JWT_ACCESS_SECRET` | yes | Blueprint (`generateValue`) | ≥ 32 characters; Render generates it |
| `WEB_APP_URL` | yes | Secret | Public https Pages URL; used in email links |
| `CORS_ORIGIN` | yes | Secret | Public https Pages origin (comma-separated if several) |
| `REFRESH_COOKIE_SECURE` | yes | Blueprint | `true` |
| `REFRESH_COOKIE_SAMESITE` | yes | Blueprint | `lax` (first-party behind the proxy); `none` also allowed |
| `MAIL_TRANSPORT` | — | Blueprint | `apps-script` (the production default; `console` is refused) |
| `MAIL_RELAY_URL` | yes | Secret | Apps Script web app URL (`https://script.google.com/macros/s/.../exec`) |
| `MAIL_RELAY_TOKEN` | yes | Secret | ≥ 32 characters, same as `RELAY_TOKEN` in the script |
| `PROXY_SHARED_SECRET` | yes | Secret | ≥ 32 characters, same value in the Pages project |
| `AI_INSIGHTS_ENABLED` | — | Blueprint | `false` until the owner approves AI spend |
| `MAIL_RELAY_TIMEOUT_MS` | — | default | `10000` |
| `JWT_ACCESS_TTL_SECONDS`, `REFRESH_TOKEN_TTL_DAYS`, `PASSWORD_RESET_TTL_MINUTES`, `INVITE_TTL_DAYS` | — | default | `900`, `30`, `30`, `7` |
| `REFRESH_REUSE_GRACE_SECONDS` | — | default | `30` (0–300; 0 turns it off). Grace for a lost refresh response, decision #86 |
| `AUTH_THROTTLE_LIMIT`, `AUTH_REFRESH_THROTTLE_LIMIT`, `AUTH_THROTTLE_TTL_SECONDS`, `DEFAULT_THROTTLE_LIMIT` | — | default | `10`, `120`, `60`, `300` per client IP |
| `AI_PROVIDER`, `AI_MODEL`, `ANTHROPIC_API_KEY`, `AI_DAILY_*`, `AI_MAX_OUTPUT_TOKENS`, `AI_TIMEOUT_MS` | — | — | Only when AI Insights is turned on |

`NODE_OPTIONS=--max-old-space-size=320` is set in the image to fit the free plan's 512 MB.

