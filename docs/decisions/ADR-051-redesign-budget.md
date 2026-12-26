# ADR-051: Redesign of the budget

- Status: Accepted; [ADR-084](ADR-084-navigation-by-task.md) moves search of the wide header into the side and adds the plan switch on a phone. [ADR-105](ADR-105-budget-calendar-month.md) replaces the setup, the period settings, the mapping, and the automation block, and shows the month stepper.
- Date: 2026-12-03
- Supersedes: the layout of S04 and of the budget setup in [ADR-032](ADR-032-budget-slice-1.md) and of the automation block in [ADR-040](ADR-040-budget-automation-rules.md); the shell row of [ADR-047](ADR-047-redesign-app-shell.md#search-and-the-bell-until-a-screen-draws-them) on `/budget`. Their rules stand.

## Context

Part 7 of the [redesign](../specs/ui-redesign.md) rebuilds the budget setup, the plan, and the form that moves a leftover. This run is one of the automatic runs of the [record](../specs/ui-redesign-runs.md): each choice below is the one the plan recommended, or follows from it.

## Decision

### The plan

- It stands in `RedesignScope` on `bg`. One header stands over loading, failure, setup, and plan. From 768px it holds the title over the period and the method, the method switch, "Tìm kiếm", and below 1024px "Thêm giao dịch"; there is no bell. A phone has search and bell and no avatar, as drawn.
- The method switch is four buttons with their own Tab stops in the look of a segmented control, with its 28px segments where the board draws 30px. A press writes the plan, so arrow keys must not step through them.
- The month stepper is hidden: the screen reads the open period only, and a period need not start on the first of a month. "Đã để dành" is hidden: "Đã chi" already counts the jars to set aside (superseded by [ADR-095](ADR-095-savings-jar-counts-transfers.md)).
- The 10px strip keeps each part's name, share, and limit, which the board leaves out. They stand on a wrapping line under it, as a part of 5% holds no words.
- "Sửa hạn mức" stands only on a limit set by hand and on envelopes. A jar whose limit is its share refuses that write; the shares are edited together in "Tỉ lệ 6 lọ".
- Envelopes are rows inside their jar. A cover asks in the alert dialog.
- A failed write and "Đã chốt kỳ…" are notices on the page, not toasts.
- Every jar card stands open on a phone, in place of the rows that opened one at a time.

### The settings

- "Thiết lập kỳ" is a card of rows, each opening a 520px dialog or a bottom sheet, the overlay of the transaction form. The boards leave the card out on a phone; it stays.
- A setting closes when its write goes through, and keeps a failure inside. The categories are mapped one write per change.
- A bottom sheet has no line under its title, so the text of a setting and of "Chuyển tiền dư" opens its body.

### The setup

- As drawn, with the start action in the header from 768px and above the bar on a phone.

### The money fields

They are the product's money field: the sign and color of their kind and the quick amounts, where the boards draw a plain figure without them. The field takes a line under the amount, which "Chuyển tiền dư" uses for "Tối đa … ₫".

## Consequences

- Members see what they saw before: the note and the locked switches of the rules, and the rest unchanged.
- The overview's budget card keeps its own words.
- The dropdowns of "Ánh xạ danh mục" make a long sheet on a phone.
