# Build from the repository root.
FROM node:24.19.0-alpine AS build
COPY --from=oven/bun:1.5.0-alpine /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /repo

# The install runs again only when one of these files changes.
COPY package.json bun.lock bunfig.toml ./
COPY apps/admin/package.json apps/admin/
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
RUN bun install --frozen-lockfile --filter @fintrack/admin

COPY . .
RUN bun run --filter "@fintrack/admin..." build

# Listens on 8080 as a non-root user.
FROM nginxinc/nginx-unprivileged:1.30.0-alpine
COPY apps/admin/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY apps/admin/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /repo/apps/admin/dist /usr/share/nginx/html
