# ADR-041: The repository is the only source of design and decisions

- Status: Accepted. [ADR-042](ADR-042-design-md-source.md) supersedes the canvas files as a source of design.
- Date: 2026-12-02
- Supersedes: [ADR-004](ADR-004-design-source-of-truth.md) (the online canvas as the origin of the repository files, and the syncing from it; the rest of ADR-004 stands)

## Context

ADR-004 made the files in `docs/design-assets/canvas/` a snapshot of an online canvas, a private Claude artifact. A design change was made online and then synced into the repository. `docs/DESIGN.md` and the [target architecture](../specs/architecture.md) also linked Claude artifacts as their originals. A source outside the repository can differ from what the repository records.

On 2026-12-02 the user decided that the design and the decisions now in the repository are its only source, with no links to those originals.

## Decision

- The canvas files, tokens, docs, and decisions in the repository are the only source of design and decisions. No online original is compared with them or synced into them.
- The docs do not link to Claude artifacts.
- A design change is made in the repository: edit the artboard in `docs/design-assets/canvas/`, then update `theme.css` and `docs/DESIGN.md` to match.
- Between repository sources the order stays: the canvas wins over `theme.css` and the text of `docs/DESIGN.md`, and a deviation from the canvas that an ADR records wins over the canvas.
- Where an earlier ADR says that a canvas sync must keep an exception or a decision, the same holds for every later edit of the canvas files.

## Consequences

- The canvas files are no longer replaced from outside, so they may be edited by hand.
- There is no rendered view of an artboard. The `.dc.html` files need a canvas runtime that the repository does not include, and the repository holds no images. A visual comparison with an artboard is made by reading its source.
- Source links of research notes in `docs/references/` are citations, not sources of design or decisions, and stay.
