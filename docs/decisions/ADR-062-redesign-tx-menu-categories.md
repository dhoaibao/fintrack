# ADR-062: The transaction menu and custom categories

- Status: Accepted
- Date: 2026-12-03
- Supersedes: in [ADR-049](ADR-049-redesign-transactions.md#the-detail-delete-and-the-form), that "Tạo danh mục mới", the row menu, "Nhân bản", and "Tạo lịch định kỳ" are not built

## Context

Run 2 of the [backend parts of the redesign](../specs/ui-redesign-backend.md) builds items 7 and 8: custom categories, and duplicate and a rule from a transaction. It is an automatic run of the [program record](../specs/ui-redesign-backend-runs.md): each choice below is the one the plan recommended, or one taken while building. No board draws a form for a category.

## Decision

### Categories

- `POST categories` creates a top-level category: a name, a kind, one of the 12 icons that the web app draws, and one of the 8 tints. The read schema still takes any icon name, so one unknown icon cannot hide the list.
- A name that equals another of its kind, ignoring case and Unicode form, children included, is refused with `409 CONFLICT`. No index holds the rule, as the spec asks for no migration: the creates of one workspace take turns on an advisory transaction lock, and each compares the names under it.
- Any member may create one, as with wallets and transactions.
- "Tạo danh mục mới" is the last row of the category `Select` of the transaction form and the rule form. `Select` takes an optional action row, which is never its value. The pickers of quick add, debt payments, and the budget have none (superseded for quick add by [ADR-071](ADR-071-quick-add-chip-pickers.md): its category chip has the row).
- The form opens over the one that asked, as a 520px dialog or a bottom sheet: "Tên danh mục", twelve icon tiles, eight tint swatches, "Hủy" and "Tạo danh mục". It starts on the icon of "Khác", blue, and the kind of the form behind it. The new category is picked there.

### The menu of a transaction

- From 768px each row of `/transactions` ends in a 28px ⋯ button (44px to touch) beside the row, not inside it: "Sửa", "Nhân bản", "Tạo lịch định kỳ", and under a line "Xóa giao dịch". The key hints of the board are left out, as no key does these. A phone row has no menu.
- The detail keeps its drawn buttons and gains a ⋯ "Thao tác khác" with "Nhân bản" and "Tạo lịch định kỳ", at both widths.
- "Tạo lịch định kỳ" is offered to the owner alone, who alone writes rules, and never for a transfer.
- "Đổi danh mục" of the board stays out.

### The filled forms

- "Nhân bản" opens the add form with the kind, amount (the user's own part of a split), title, category, wallets, and note; the date and time are now and no split is copied.
- "Tạo lịch định kỳ" opens the rule form over `/transactions`: monthly, every month, from today (superseded by [ADR-064](ADR-064-rule-from-transaction-starts-tomorrow.md): from tomorrow), on the day of the transaction in the workspace's time zone. For a day after the 28th the day is left empty and asked for.
- Neither saves anything by itself; both go through the existing calls.

## Consequences

- A new expense category has no jar until it is mapped, and shows in the budget as a line of its own.
- Every other writer of categories must take the same lock, or the name rule can be broken.
- A category cannot be renamed, recolored, or deleted.
