# ADR-004: Design canvas as the design source of truth

- Status: Accepted. [ADR-042](ADR-042-design-md-source.md) supersedes the canvas as a source of design, and the online canvas and its syncing went with [ADR-041](ADR-041-repository-only-sources.md).
- Date: 2026-11-26
- Supersedes: —

## Context

The repository held PNG exports, token files, and a written standard, but not the design canvas they came from. The token files did not fully match the canvas: `--secondary` differed from F01 and F02, three colors used on the canvas had no token, and some artboards use font sizes and radii outside the token scale. The earlier rule allowed color, typography, and radius values only from `theme.css`.

## Decision

- A snapshot of the canvas source is stored in `docs/design-assets/canvas/` and is the design source of truth.
- The canvas wins over `theme.css` and the text in `docs/DESIGN.md`.
- The PNG exports and `tokens.json` are removed. `theme.css` is the only token file.
- `theme.css` follows the canvas: `--secondary` becomes `#E2E8F0`, and `ink-50`, `ink-800`, and `danger-bg-hover` are added.
- Acceptance criteria that compare the UI with reference images compare it with the canvas artboards instead.
- Font sizes and radii outside the token scale are allowed where the canvas uses them. Colors still go through tokens.

How to apply and sync the snapshot is described in [DESIGN.md](../DESIGN.md#source-of-truth).

## Consequences

- This changes the token-only requirement in [phase 1](../specs/phase-1-foundation.md), the matching project rule in `AGENTS.md`, and the visual acceptance criteria in phases 1 to 3.
- A design change is made on the canvas, then synced into the repository together with any token updates.
- Token values and usage rules no longer need to be kept in two token files; the usage rules are in `docs/DESIGN.md`.
- The `.dc.html` files need the canvas runtime to render, which the repository does not include. With no images in the repository, a visual comparison needs the private online canvas, which can differ from the snapshot.
- Differences inside the canvas are tracked as open questions in `docs/DESIGN.md`.
