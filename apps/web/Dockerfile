# Build from the repository root.
FROM node:24.19.0-alpine AS build
RUN npm install --global pnpm@12.15.0
WORKDIR /repo

# The store layer is rebuilt only when the lockfile changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@fintrack/web..."
RUN pnpm --filter "@fintrack/web..." run build

# Listens on 8080 as a non-root user.
FROM nginxinc/nginx-unprivileged:1.30.0-alpine
COPY apps/web/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY apps/web/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
