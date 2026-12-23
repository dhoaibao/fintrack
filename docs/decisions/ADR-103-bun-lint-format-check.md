# ADR-103: Bun lints, formats, and type-checks

- Status: Accepted
- Date: 2026-12-23
- Supersedes: [ADR-001](ADR-001-tech-stack.md) (ESLint and Prettier in its monorepo line; the rest stands)

## Context

On 2026-12-23 the user asked to use the native type check, linter, and formatter of Bun 1.5.0, in full, and to lose no lint rule on the way. It follows the [Bun program](../specs/bun-migration.md), which moved the package manager, the runtime, and the tests.

## Decision

- **`bun run lint` is `bun lint`,** once for the whole repository. The settings are in `[lint]` of `bunfig.toml`. ESLint, `typescript-eslint`, `eslint-plugin-react-hooks`, `globals`, and every `eslint.config.js` are gone.
- **Every rule and option is written out.** Without that, Bun reports most rules as warnings, which do not fail the command, loosens the options of eight, and leaves out `no-require-imports` and most of the React rules. An empty options object does not bring a default of ESLint back.
- **`bun run format` and `format:check` are `bun fmt`,** with `[fmt]` in `bunfig.toml`, which also holds what `.prettierignore` listed. Prettier is gone.
- **`bun run typecheck` runs `bun check`** in each package. It only checks, so `tsc` still builds `packages/*` and the API and still comes before `vite build`.
- **`apps/api/tsconfig.json` sets `declaration: false`.** `bun check` reports the declarations of two test helpers, which `tsc --noEmit` did not. `tsconfig.build.json` still emits and checks the declarations of `src`.

Compared before ESLint was removed: for each of the 636 TypeScript files, no rule that ESLint had on is off, weaker, or looser, and on the documented bad example of each rule, `bun lint` reported everything that ESLint did.

On, and not before:

- `bun:test/no-disabled-tests` and `no-export` (warnings), `no-focused-tests`, `valid-describe-callback`, `valid-expect`, and `valid-expect-in-promise`.
- `react/jsx-key` and `react/jsx-uses-react`.
- `react-hooks/rules-of-hooks` and `exhaustive-deps` now also reach the two `vite.config.ts` files.
- `no-unused-private-class-members` also reports TypeScript `private` members.

## Consequences

- **There are two TypeScript versions.** `bun check` reports as TypeScript 7.1 does, and `tsc` of the catalog builds with 6. An error can show in one and not in the other. The catalog stays on 6, because the Better Auth wrapper rejects 7.
- **A new Bun version can change the lint rules, the formatting, and the type errors,** besides the runtime and the test runner. Run `bun run lint`, `format:check`, and `typecheck` when the version changes, and look at the rules that are on by default (`bun lint --print-config FILE`).
- A rule that `bunfig.toml` does not name follows the default of Bun.
- The ESLint and Prettier editor extensions find no settings. The repository has no editor settings of its own.
- Type-aware rules (`bun lint --type-aware`) stay off, as before.
