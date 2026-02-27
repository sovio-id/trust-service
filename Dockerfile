FROM oven/bun:1.3.3-alpine

WORKDIR /app

# Copy package manifests for all workspaces first for better layer caching.
# Dependencies are only reinstalled when these files change.
COPY package.json bun.lock ./
COPY packages/config/package.json packages/config/
COPY packages/db/package.json packages/db/
COPY apps/server/package.json apps/server/

RUN bun install --frozen-lockfile

# Copy workspace package sources after installing deps
COPY packages/ packages/
COPY apps/server/ apps/server/

EXPOSE 3000

WORKDIR /app/apps/server

CMD ["bun", "run", "src/index.ts"]
