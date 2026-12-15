# ADR-054: Redesign of AI quick add and the AI providers

- Status: Accepted; [ADR-084](ADR-084-navigation-by-task.md) moves search of the wide header into the side and leads the account menu's "Cài đặt" to the page "Cài đặt"; [ADR-096](ADR-096-quick-add-model-only.md) removes the built-in rules from the chain and from its line.
- Date: 2026-12-03
- Supersedes: the layout of S02 in [ADR-017](ADR-017-quick-add-screen-deviations.md) and [ADR-023](ADR-023-quick-add-ai-states.md); the layout and the form of S07 in [ADR-020](ADR-020-ai-providers-screen.md); the shell row of [ADR-047](ADR-047-redesign-app-shell.md#search-and-the-bell-until-a-screen-draws-them) on the AI providers. The behavior and the words of those ADRs stand, except as listed.

## Context

Part 10 of the [redesign](../specs/ui-redesign.md) rebuilds AI quick add, its item cards, which "Cần xác nhận" shares, and the AI provider settings. This run is one of the automatic runs of the [record](../specs/ui-redesign-runs.md): each choice below is the one the plan recommended, or follows from it.

## Decision

### Quick add

- It stands in `RedesignScope`: a 760px dialog from 768px, below it the sheet of the redesign, which gains an optional drawn head and a `bg` ground in `packages/ui`.
- The line under the title names the chain in words. Its dot is muted: the boards draw it green, which no word says.
- The chips of an item keep the platform's own controls under them; the pickers of the product have no chip trigger (superseded by [ADR-071](ADR-071-quick-add-chip-pickers.md): they open the pickers of the product).
- Kept although the boards leave them out: the badge of who read the text, the learn checkbox, the partial save, the confidence badge (at the end of the chips, where it takes no room from the title; its ring is gone), the back button of a phone's results, the words of ADR-023 in the no-provider card, and "để" in the key hint.

### The AI providers

- The screen draws its own header without a bell, and "Thêm giao dịch" below 1024px, which the row above it held. The settings card beside it is gone from 768px, as the sidebar holds both entries; the notification settings keep the card until their part.
- Kept although the boards leave them out: temperature, the time limit, "Bật", the removal, "Cập nhật key", and the model in each row.
- The form opens in the 520px dialog of the product's forms, where the board draws 560px. A profile with a stored key gives the key and the model a line each, so that the placeholder of the key reads whole.
- "Lưu và thêm vào cuối chuỗi" stays, where the board writes "Lưu và thêm vào chuỗi", and the removal confirms with "Xóa nhà cung cấp". "Hủy" keeps its spelling.
- The key is held only by the open form, as ADR-020 sets out, and is dropped when it closes.

### Words that change

The line under the title, the count of the list, the labels of the figures on a phone, the badges of what comes later, "N khoản đã nhận ra", "Tổng chi", the segments of the protocols, and the line of the chain under the title of quick add.

## Consequences

- Write results stay as toasts and notices, in the look of the toast layer until the cleanup run.
- Only the notification settings still stand under the shell's row, which tests of the row use.
- The dialog of the form covers the list: a row changes while it is open only from elsewhere, and the form still follows it.
