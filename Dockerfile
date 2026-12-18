# Copyright 2026 AYANWORKS Technology Solutions Private Limited
# SPDX-License-Identifier: Apache-2.0

FROM oven/bun:1.4.5-alpine

WORKDIR /app

# Copy package manifests for all workspaces first for better layer caching.
# Dependencies are only reinstalled when these files change.
COPY package.json bun.lock ./
COPY packages/config/package.json packages/config/
COPY packages/db/package.json packages/db/
COPY apps/server/package.json apps/server/

RUN bun install

# Copy workspace package sources after installing deps
COPY packages/ packages/
COPY apps/server/ apps/server/

EXPOSE 3000

WORKDIR /app/apps/server

CMD ["bun", "run", "src/index.ts"]
