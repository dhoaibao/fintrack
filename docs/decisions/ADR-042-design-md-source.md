# ADR-042: DESIGN.md is the design standard; the canvas files are removed

- Status: Accepted
- Date: 2026-12-02
- Supersedes: [ADR-004](ADR-004-design-source-of-truth.md) and [ADR-041](ADR-041-repository-only-sources.md) in every part that makes the canvas artboards a source of design. That the repository is the only source, and that the docs do not link to Claude artifacts, stands.

## Context

The design source was a set of canvas artboards in the repository. They need a canvas runtime that the repository does not include, so none of them can be rendered, and the screens of phases 1 to 3 are built. On 2026-12-02 the user decided to bring every rule and pattern into `docs/DESIGN.md` and to remove the design assets folder.

## Decision

- The 23 artboards and their index are removed. The token file moves, unchanged, to `packages/ui/src/theme.css`.
- Design has two sources. `theme.css` is the only file that holds token values, and it wins for them. `docs/DESIGN.md` holds everything else: rules, component patterns, screen layouts, and the font sizes and radii outside the token scale.
- A design change is made in `docs/DESIGN.md` and `theme.css`, together with the code. A change that departs from an accepted decision still needs an ADR.
- A deviation from an artboard that an earlier ADR records stays decided. `docs/DESIGN.md` describes the result.
- Where an earlier ADR or spec names an artboard, or speaks of the canvas or of a canvas sync, it records what was true then. A design rule that it states still applies. A comparison that is still to be made is made against `docs/DESIGN.md`.
- Acceptance criteria that were met against the artboards stay met.
- Five places where the screens depart from a non-negotiable rule of `docs/DESIGN.md` are accepted as exceptions, and the rules name them: some 600 weights, button heights of 40, 44, and 52px, the compact proportion bar, two cards with a line, and the closed jar row on a phone without the pace line. The user decided this on 2026-12-02.
- Code comments that cite an artboard file, with or without line numbers, stay. The cited text is in the git history, at commit `bad175c`.

## Consequences

- Layout detail that `docs/DESIGN.md` does not carry is found only in the product code and the git history.
- `docs/DESIGN.md` has to be updated when a screen's layout or pattern changes.
- Token values no longer live under `docs/`; the UI package holds them.
