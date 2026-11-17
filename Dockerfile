# Copyright 2026 AyanWorks Technology Solutions Pvt. Ltd.
# SPDX-License-Identifier: Apache-2.0
#
# Trust-registry (CDPI PoC v0.2) image.
#
# Build:     docker build -t trust-registry:local .
# Run:       docker run --rm -p 3000:3000 \
#              -e DATABASE_URL=postgres://... \
#              -e OPENBAO_ADDR=http://openbao:8200 \
#              -e OPENBAO_TOKEN=... \
#              trust-registry:local
# Full stack: docker compose up -d --build

FROM oven/bun:1.3.3-alpine AS build

WORKDIR /app

# Manifests first so dependency installation is cached across source changes.
COPY package.json bun.lock ./
COPY packages/config/package.json packages/config/
COPY packages/db/package.json packages/db/
COPY apps/server/package.json apps/server/

# Not frozen: the checked-in lockfile was produced by a different Bun patch
# version than the base image, which makes --frozen-lockfile reject it.
RUN bun install

COPY packages/ packages/
COPY apps/server/ apps/server/

# Bundle the server (and the db workspace) into dist/index.mjs.
WORKDIR /app/apps/server
RUN bun run build

FROM oven/bun:1.3.3-alpine AS runtime

ENV NODE_ENV=production \
    PORT=3000 \
    MIGRATIONS_FOLDER=/app/packages/db/migrations

WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
# Copy workspaces wholesale: Bun links dependencies via relative symlinks in
# each workspace's node_modules, and @trust-service/db exports ./src/index.ts,
# which the one-shot seed script imports directly. Keeping the full workspace
# trees means both the bundled dist and the source-based seed resolve.
COPY --from=build /app/packages ./packages
COPY --from=build /app/apps/server ./apps/server

COPY docker/entrypoint.sh /usr/local/bin/trust-registry-entrypoint.sh

RUN chmod +x /usr/local/bin/trust-registry-entrypoint.sh \
    && addgroup -S trust \
    && adduser -S -G trust trust \
    && chown -R trust:trust /app

USER trust
WORKDIR /app/apps/server

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=3s --retries=5 --start-period=20s \
  CMD bun -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health/live').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/usr/local/bin/trust-registry-entrypoint.sh"]
CMD ["bun", "run", "dist/index.mjs"]
