# Build from the repository root. One image runs the API, the worker, and the
# migrator with different commands (ADR-001). Bun installs (ADR-100) and runs
# them (ADR-101); the build stages stay on the Node.js image.
FROM node:24.19.0-alpine AS manifests
COPY --from=oven/bun:1.5.0-alpine /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /repo
# The installs run again only when one of these files changes.
COPY package.json bun.lock bunfig.toml ./
COPY apps/api/package.json apps/api/
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/

# Without --omit=peer, optional peers bring Vite, Vitest, and jsdom along. A
# peer that the API needs at run time has to be a dependency of its own.
FROM manifests AS dependencies
RUN bun install --frozen-lockfile --production --omit=peer --filter @fintrack/api

FROM manifests AS build
RUN bun install --frozen-lockfile --filter @fintrack/api
COPY . .
RUN bun run --filter "@fintrack/api..." build

FROM oven/bun:1.5.0-alpine
ENV NODE_ENV=production
# infra/docker-compose.yml calls `node`, so that the same file also starts an
# older Node.js image at a rollback. Here that name is Bun.
RUN ln -s /usr/local/bin/bun /usr/local/bin/node
# The migrator looks for ../../drizzle from dist/database, and the links in
# node_modules are relative to the repository root, so the layout stays.
WORKDIR /app/apps/api
COPY --from=dependencies /repo/node_modules /app/node_modules
COPY --from=dependencies /repo/packages/shared /app/packages/shared
COPY --from=dependencies /repo/apps/api ./
COPY --from=build /repo/packages/shared/dist /app/packages/shared/dist
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/api/drizzle ./drizzle
USER bun
CMD ["bun", "dist/main.js"]
