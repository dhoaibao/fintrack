# Build from the repository root. One image runs the API, the worker, and the
# migrator with different commands (ADR-001).
FROM node:24.19.0-alpine AS build
RUN npm install --global pnpm@12.15.0
WORKDIR /repo

# The store layer is rebuilt only when the lockfile changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@fintrack/api..."
RUN pnpm --filter "@fintrack/api..." run build
RUN pnpm --filter @fintrack/api deploy --legacy --prod /out

FROM node:24.19.0-alpine
ENV NODE_ENV=production
# The migrator looks for ../../drizzle from dist/database, so the layout stays.
WORKDIR /app/apps/api
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/api/drizzle ./drizzle
USER node
CMD ["node", "dist/main.js"]
