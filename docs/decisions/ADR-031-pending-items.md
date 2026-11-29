# ADR-031: Pending quick-add items

- Status: Accepted
- Date: 2026-11-29
- Supersedes: the pending-items start condition in the [AI quick add spec](../specs/phase-2-ai-quick-add.md#pending-items-last-slice) and the mobile save button and question helper in [ADR-017](ADR-017-quick-add-screen-deviations.md)

## Context

The final quick-add slice needs a way to save ready items while other items wait for confirmation. The spec requires an S03 artboard before this work; the user instead chose to build the screen from the existing interface and tokens. Pending items must not affect balances or totals.

## Decision

- S02 offers a partial save when at least one item is ready and one is not. It retains the waiting items as edited, including empty fields, and the learning choice. An item explicitly removed with the X is discarded instead.
- Store pending items in a nullable `ai_parses.pending` JSON value scoped to the workspace, not as transactions. A saved parse is saved only once. The save, confirmation, discard, and undo operations lock the parse. Confirmation validates workspace references and creates at most one quick-add transaction per item; it applies the original learning choice. Undo removes the parse's pending items as well as its transactions, but does not undo learning.
- S03 shows a workspace-wide “Cần xác nhận” section above the page states, independent of the selected month. It reuses the quick-add item cards, with actions to save or discard each item. Pending values do not count in balances or totals. Unavailable references appear empty and must be chosen again. Edits on S03 are not saved until confirmation.
- S02 follows the canvas partial-save labels and full question helper. S03 uses existing typography, tokens, cards, and controls. The secondary button uses `--secondary`, as required by [ADR-006](ADR-006-design-system-foundation.md), rather than the lighter color drawn on the canvas. Mobile actions have at least a 44px touch target.
- The API lists pending items, confirms one, and discards one under the workspace quick-add routes. A missing or already resolved item returns 404. Existing saves without pending items remain supported.

## Consequences

- No S03 artboard or canvas edit is required. The implementation and browser checks establish the screen's appearance.
- There is no batch confirmation or undo of a single confirmation or discard. Correct-on-first-try is recorded at the initial save and is not recomputed.
- A nullable column, check, and partial index require an additive migration. Pending items are retained with the parse until resolved or undone.

## Rejected

- **Wait for an artboard:** the user chose to proceed using the existing UI.
- **Flag transaction rows:** pending values may be incomplete and would need exclusion from every financial aggregate.
- **A separate pending table:** adds a second data surface and locking complexity for items already owned by a parse.
- **Browser storage:** would not survive reload or be shared across workspace sessions.
