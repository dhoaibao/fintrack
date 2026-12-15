# ADR-018: Command palette before AI, and where it leaves the canvas

- Status: Accepted; [ADR-047](ADR-047-redesign-app-shell.md#command-palette) replaces the top bar and the width from which the palette exists; [ADR-096](ADR-096-quick-add-model-only.md) removes the preview and the direct save.
- Date: 2026-11-29
- Supersedes: —

## Context

F07 draws the command palette (`C-Shell.dc.html` lines 201–231) with AI connected and with every screen built. Slice 4 of the [AI quick add spec](../specs/phase-2-ai-quick-add.md) builds it on the rule engine, when only Tổng quan and Giao dịch are built. The artboard draws one state: a certain item above a list of screens. Where the canvas is followed as drawn, [ADR-004](ADR-004-design-source-of-truth.md) applies; this ADR lists the exceptions and what the spec leaves open. On 2026-11-29 the user chose to list only the built screens and to make the drawn shortcuts work, and approved the rest with the plan of the slice.

## Decision

### Screens and shortcuts

- **Rows:** only Tổng quan and Giao dịch are listed, not Ngân sách, Mục tiêu, or Nợ. The actions are "Thêm giao dịch" (the manual form) and "Nhập AI" (S02). Text matches a label without regard to case or Vietnamese marks, with đ read as d.
- **Shortcuts:** G then T opens Giao dịch, the one built screen that the artboard gives a shortcut. The T must come within 1 second. Nothing happens in a field, with a modifier, for a held key, while an input method composes, or while a dialog is open.
- **Opening:** ⌘K, Ctrl+K, or the "Tìm" button. The button shows "⌘K" on every system, as drawn (superseded by [ADR-027](ADR-027-toast-placement-and-key-hints.md)). ⌘K does nothing while any dialog is open. The palette and the shortcuts exist only from 1024px. A palette that is open stays open, narrower, when the window shrinks below that.

### What the artboard does not draw

- **No AI claim** (as in [ADR-017](ADR-017-quick-add-screen-deviations.md)): "AI đã hiểu câu bạn gõ" reads "Bộ quy tắc đã hiểu câu bạn gõ". It shows with the pill "↵ Lưu", only when ↵ will save.
- **Other previews** have the pill "↵ Kiểm tra". One item reads "Mở Nhập AI để kiểm tra rồi lưu". Several read "Tách được N giao dịch, mở Nhập AI để kiểm tra", without the row of values. A value that was not read shows "Chưa rõ". While saving, the pill reads "Đang lưu…".
- **A preview** shows when at least one item has an amount, also one that waits for the answer about "chia N". The two screens stay under it, as drawn; the actions do not.
- **Lists:** the actions have the heading "THAO TÁC". With nothing to list, "Không có kết quả" shows. Text over the limits of a parse shows S02's message about them.
- **Field and choice:** the empty field reads "Tìm màn hình hoặc gõ khoản chi", and screen readers get the title "Tìm nhanh". The field has the focus ring of other fields. The chosen preview has a ring, so that the choice can be seen when the arrow keys move between it and the rows.
- **Place and shadow:** the panel hangs near the top of the window, so that the field does not move as the list changes. It uses the overlay shadow of the tokens.
- **Top bar:** the two sides of the bar now share the space around the tabs equally, in place of two fixed widths of 240px, which have no room for "Tìm". Below about 1100px the right side needs more than its half, and the tabs sit left of center.

### ↵ on a preview

- **The preview** is made in the browser by the rule engine, from the wallets, the categories, and the learned rules, which a new read-only route returns (`GET /api/workspaces/:workspaceId/merchant-rules`). Typing sends no text. The rules are read at each opening, and again after a quick-add save or undo.
- **Saving directly** needs exactly one certain item and all that data. ↵ then parses through the API, and saves only if the parse is one certain item equal to the preview in kind, amount, merchant, category, wallet, date, and split. So nothing is saved that was not shown.
- **Otherwise S02 takes over.** With nothing parsed, or a parse that failed, S02 opens with the text and parses it as soon as it can, unless the text is edited first. This is new behavior of S02. A parse that differs from the preview opens as it is, without a second parse.
- **A save without an answer** opens S02 on the unsettled save of ADR-017, and a refused save opens S02 with the result and the error. While an earlier save is unsettled, ↵ opens S02 on it and drops the text of the palette.
- **Closing:** closing during the parse drops it and saves nothing. During the save the palette does not close.
- **Text of S02:** a direct save keeps the sentence that was typed in S02 and not saved. Handing text over to S02 replaces it.
- **Parse timeout:** a parse, in S02 too, now gives up after 20 seconds with the connection message. Before, it waited without end.

## Consequences

- The known limit of ADR-017 also holds for a save made from the palette.
- A screen that gets built adds its row, and its shortcut if the artboard draws one.
- From slice 6, a parse can use a provider. A certain item is still never sent to one, so ↵ on a preview stays local to the rules. S02 parsing on opening must then count as a request that the user asked for.
- A canvas sync must keep these exceptions.
