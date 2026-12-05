# ADR-071: The chips of an item open the pickers of the product

- Status: Accepted
- Date: 2026-12-05
- Supersedes: in [ADR-054](ADR-054-redesign-ai.md#quick-add), that the chips of an item keep the platform's own controls; in [ADR-062](ADR-062-redesign-tx-menu-categories.md#categories), that the category picker of quick add has no action row

## Context

The category, wallet, and date chips of an item card opened the list and the calendar of the browser, because the pickers of the product had no chip trigger. The user asked for the product's own components there, and for creating a category from the chip, and approved this change on 2026-12-05. The card is the one of quick add and of "Cần xác nhận".

## Decision

- `Select` and `DatePicker` can open from a chip in place of a field ([DESIGN.md](../DESIGN.md#pickers)). The label names the chip and the layer, and is not seen. What opens is unchanged: a popover from 768px, a bottom sheet below.
- The category chip lists the categories under "Chi" and "Thu" with their icon boxes; the wallet chip lists the wallets with their color square and balance; both as the transaction form draws them. Neither list has a search.
- The date chip opens the calendar with "Hôm nay" and "Hôm qua", and on a phone holds the day until it is confirmed. A date can no longer be typed.
- The category list ends in "Tạo danh mục mới", which opens the category form of [ADR-062](ADR-062-redesign-tx-menu-categories.md#categories) over quick add or over the transactions screen. The new category takes the kind of the item, is picked on it, and the focus returns to the chip. Any member may create one.
- The wallet chip has no action row.

## Consequences

- A category created from a chip stays when the items are then dropped, and cannot be renamed or deleted.
- An item cannot get a category of the other kind from this form: the form has no choice of kind.
- A change to a layer of `Select` or `DatePicker` now also shows on the item cards.
