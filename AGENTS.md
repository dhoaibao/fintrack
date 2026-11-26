<!-- b-init-managed:start -->
# Agent Instructions

## Repository Purpose

FinTrack is a web app for Vietnamese users to track spending and plan their personal finances. It is multi-user and self-hosted on a VPS with Docker. The repository currently holds docs and design assets, with no application code or manifests yet.

## Project Operating Guide

### Read before working

- [`docs/DESIGN.md`](docs/DESIGN.md): UI standard, the F01–F07 and S01–S08 code table, and non-negotiable rules. Canvas source and tokens are in `docs/design-assets/`.
- [`docs/specs/architecture.md`](docs/specs/architecture.md): target architecture, modules, data, and roadmap.
- [`docs/specs/phase-1-foundation.md`](docs/specs/phase-1-foundation.md): scope and acceptance criteria of the current phase.
- [`docs/decisions/`](docs/decisions/README.md): [ADR-001](docs/decisions/ADR-001-tech-stack.md) (stack), [ADR-002](docs/decisions/ADR-002-money-and-tenancy.md) (money and workspaces), [ADR-003](docs/decisions/ADR-003-ai-providers.md) (AI providers), [ADR-004](docs/decisions/ADR-004-design-source-of-truth.md) (design source of truth).

### Architecture and change map

The planned `apps/`, `packages/`, and `infra/` directories do not exist yet. Place new code according to the [repository layout and module table](docs/specs/architecture.md#repository-layout). Modules call each other only through exported services and never access another module's tables.

### Sources of truth

- The `Status` line in each file under `docs/specs/` states whether that spec is `draft`, `approved`, or `implemented`.
- For UI, the canvas snapshot in `docs/design-assets/canvas/` overrides the tokens and written description. See [the source-of-truth rules](docs/DESIGN.md#source-of-truth) before using or syncing it.

### Documentation

See [`docs/README.md`](docs/README.md) before creating or updating project docs.

## Verification

TODO: no lint, format, type-check, test, or CI configuration exists yet. [Phase 1](docs/specs/phase-1-foundation.md) plans these checks; add each command here once the repository defines it.
<!-- b-init-managed:end -->

## Project Rules

These rules are mandatory.

- ALWAYS ask before deleting files or directories, pushing, or doing anything that touches the remote (`origin`).
- Money is `bigint` VND and always positive; the direction lives in `kind`. Never use floating-point numbers for money.
- Every business-data query must be scoped by `workspace_id`.
- AI API keys are used only in the backend and are encrypted at rest; only the last 4 characters are ever returned.
- The UI is in Vietnamese, with no emoji. Take colors from the tokens in `docs/design-assets/tokens/theme.css`; take typography and corner radii from those tokens, or from the design canvas where it goes outside the token scale. Never invent values.
- When deviating from a spec or ADR, record a new ADR in `docs/decisions/` and tell the user.
- Do not work outside the scope of an `approved` spec; ask when unclear.
