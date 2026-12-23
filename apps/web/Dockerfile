# Build from the repository root.
FROM node:24.19.0-alpine AS build
COPY --from=oven/bun:1.5.0-alpine /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /repo

# The install runs again only when one of these files changes.
COPY package.json bun.lock bunfig.toml ./
COPY apps/web/package.json apps/web/
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
RUN bun install --frozen-lockfile --filter @fintrack/web

COPY . .
RUN bun run --filter "@fintrack/web..." build

# Listens on 8080 as a non-root user.
FROM nginxinc/nginx-unprivileged:1.30.0-alpine
COPY apps/web/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY apps/web/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
