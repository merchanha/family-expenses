# syntax=docker/dockerfile:1
# Tandem API image (P9, FOR-144). Build context = repo root (pnpm workspace):
#   docker build -f apps/api/Dockerfile -t tandem-api .
# Debian bookworm-slim + OpenSSL 3 in both stages, so the Prisma engines built here match at runtime.

FROM node:22-bookworm-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
# pnpm version comes from "packageManager" in the root package.json.
RUN corepack enable
WORKDIR /repo

# ---- build: install the API's slice of the workspace, build @tandem/shared then the API ----
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
# postinstall runs `prisma generate`, which needs the schema.
COPY apps/api/prisma apps/api/prisma
RUN pnpm install --frozen-lockfile --filter "@tandem/api..."
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @tandem/shared build && pnpm --filter @tandem/api build
# Production dependencies only, with @tandem/shared copied in (not symlinked), then the Prisma client.
RUN pnpm --filter @tandem/api deploy --prod /out \
  && cp -r apps/api/dist /out/dist \
  && cd /out && ./node_modules/.bin/prisma generate

# ---- runtime ----
FROM node:22-bookworm-slim AS runtime
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
# Plain (uncolored) Nest logs in Render's log stream.
ENV NO_COLOR=1
# Render free = 512 MB RAM. Cap the V8 heap and leave room for the Prisma engine and buffers.
ENV NODE_OPTIONS=--max-old-space-size=320
WORKDIR /app
# Root-owned files: the non-root user can read and run them but not change them.
COPY --from=build /out/package.json ./package.json
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/prisma ./prisma
COPY --from=build /out/dist ./dist
USER node
# Render injects PORT (default 10000); main.ts listens on it.
EXPOSE 10000
# Migrations run before the new version serves (Render's free plan has no pre-deploy command).
# If `migrate deploy` fails, the container exits, the deploy fails its health check and the
# previous version keeps serving. Prisma Migrate uses DIRECT_URL; the app uses DATABASE_URL.
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
