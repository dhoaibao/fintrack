# ADR-101: Bun runs the backend

- Status: Accepted
- Date: 2026-12-23
- Supersedes: [ADR-100](ADR-100-bun-package-manager.md) (its line "Node.js 24 still runs everything else", for the API, the worker, the migrator, the e2e API, and the API integration tests; the rest of ADR-100 stands)

## Context

ADR-100 made Bun the package manager and left Node.js as the runtime. This is the second run of the [program record](../specs/bun-migration.md). The user approved it on 2026-12-23, after trials on a copy of the repository.

## Decision

- **Bun 1.5.0 runs the API, the worker, the migrator, and the grant-admin command,** in production and in development, and the test API of the browser tests.
- **The API image** ends on `oven/bun:1.5.0-alpine` and runs as its user `bun`, because the image runs as root otherwise. The build stages stay on the Node.js image.
- **`infra/docker-compose.yml` keeps calling `node`,** which the API image links to Bun. A rollback runs the Compose file of the head of `main` with an earlier image, and those images have no `bun`. The smoke test checks that `node` in the image is Bun and that the API and the worker run it. The commands can say `bun` once no release before this one is a rollback target.
- **The API integration tests run on Bun,** still with Vitest, with `--pool=threads`: the default pool of Vitest does not start on Bun. The unit tests, Vite, and Playwright stay on Node.js. Since [ADR-102](ADR-102-bun-test.md), `bun test` runs the unit and integration tests.
- **Development loads `.env` with `bun --env-file`.** Bun expands `$NAME` in a value, also inside single quotes, so a literal `$` is written `\$`. Production has no `.env` in the image.

## Consequences

- Tried with Node.js 24.19.0 and Bun 1.5.0, in both directions: a session, a password hash, and a stored provider key that one wrote are read by the other.
- The guard of [ADR-019](ADR-019-ai-provider-calls.md) now rests on Bun's `node:http` and `node:https`. Its unit tests run on Bun since [ADR-102](ADR-102-bun-test.md): `bun run --filter @fintrack/api test`. `bun-runtime.int-spec.ts` checks on Bun that a kept connection does not skip the address check, and the integration test I-9 that no proxy is used. No automatic test covers a certificate that must be refused. **Try the guard again when the Bun version changes.**
- `bun --watch` restarts the API and the worker without running their shutdown hooks. Ctrl+C still runs them.
- `tsc` and `@types/node` stay, and the code keeps using the `node:` modules.
- Not tried: arm64, and the processor of the server. Before the first deploy, run `docker run --rm oven/bun:1.5.0-alpine bun --version` on the server.
