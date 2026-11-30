# ADR-039: The full overview

- Status: Accepted
- Date: 2026-11-30
- Supersedes: parts of [ADR-017](ADR-017-quick-add-screen-deviations.md) only where it left S01 for a later phase; none of its decisions changes.

## Context

Requirement 6 of [Phase 3](../specs/phase-3-financial-planning.md) asks for the full S01 on both layouts: a 12-month chart of total assets, the month's figures, jars, recent transactions, spending by category, one suggestion, goals, upcoming payments, and a way to show or hide blocks. [ADR-038](ADR-038-notifications.md) records the approval of slice 5. 5c is the figures, and 5d the screens.

On 2026-11-30 the user asked for the rest of phase 3 to be built by recommendation, without further questions. These decisions are accepted under that instruction. The user did not review them item by item.

## Decision

### Where the figures come from

- `GET /api/workspaces/:workspaceId/overview/insights` gives what is new: the assets series, the month's income and spending by parent category, the payments that come up, and the suggestions. Any member reads it.
- `GET /overview` keeps its fields. A larger `/overview` is rejected: every write reads it again, and would rebuild all of this.
- The jars, the goals, and the recent rows come from the budget view, the goal view, and the transaction list that S04, S05, and S03 read. A copy in the overview would be a second source for one figure.
- The `insight` module has no table and no job. It composes exported services.
- Every sum or derived figure travels as a total of up to 30 digits, also the totals of `/overview`, and ledger sums are `numeric`. So no accepted entry makes S01 fail.

### The figures

- **Total assets over time:** one point for each month of the workspace's clock, up to 12, none before the month the workspace was created. A point is the opening balances plus all income minus all spending up to that month's end. The current month's point is what is held now. Opening balances count in every month, because they were held before tracking began; counting them from a wallet's creation would show a rise that no income made.
- **The month** is the calendar month, as `/overview` counts it, not the budget period. Income and spending are added up under parent categories, the largest first. A split counts with the part the workspace paid. Spending also gives the month before over the same days.
- **Upcoming:** from today through 13 days later, by date, with a total: debts not paid for their cycle with an amount due ([ADR-038](ADR-038-notifications.md)), and the next date of each active recurring expense.

### Suggestions

At most one of each, in this order:

1. A debt due within 3 days, the nearest.
2. A paced top-level bucket over 85% of its limit, the fullest.
3. A goal behind schedule, the one with the nearest deadline.
4. A category whose spending in the open budget period is at least 30% above its average over up to 3 complete periods since the workspace was created, the one with the largest excess in đồng. The average is compared in integers, without rounding, and the percent is rounded down.

Each has a key made of its type, its subject, and its period, month, or due date, so that dismissing one hides only that one. Its button opens a screen: the debt, `/budget` for a bucket or a category, or the goal. "Đặt giới hạn" on the artboard is left out, because only the envelope method has a limit for a category.

### The screen (5d)

S01 follows [S-Overview-Desktop](../design-assets/canvas/S-Overview-Desktop.dc.html), [S-Overview-Mobile](../design-assets/canvas/S-Overview-Mobile.dc.html), and the chart rules of [C-Charts](../design-assets/canvas/C-Charts.dc.html).

- Each block loads and fails by itself, with "Thử lại".
- The header, the hero, and the two month cards always show. "Tùy chỉnh" on a wide screen, and "Chọn mục hiện trên Tổng quan" as the last row of a phone, open switches for six blocks: jars, transactions, categories, suggestion, goals, upcoming. The choice is kept in the browser for each user and workspace; a server table is rejected. When one card of a row is hidden, the other takes the row, and two cards of a row share its height.
- On a phone, "Xem thêm" has rows for categories, goals, and upcoming that open in place. There is no screen of categories to link to.
- The chart is inline SVG: "1N" (12 months) as drawn, or "6T" (6), month labels every 3 months and "Nay", and a dark pill with the month and the amount on hover, focus, or tap. With less history it has fewer points, and with one point a flat line.
- Chart month labels use `ink-500`, as the debt chart does. This answers the open question in [DESIGN.md](../DESIGN.md).
- Category colors are bound by name as C-Charts draws them: Ăn uống, Di chuyển, Mua sắm, Hóa đơn, Giải trí, and Học tập take chart colors 1 to 6, Sức khỏe the 7th, other categories a free one in the order of the categories, and what is past the segments is "Khác" in its gray. Every segment has a text label.
- The suggestion card shows the first suggestion that is not dismissed. "Để sau" hides its key in the browser. With none left, the block is not drawn.
- A jar tile shows the percent used, rounded down, and what is left, or that it is nearly used up above 85%; a jar to set aside reads as on S04. With no plan the block offers to set one up.
- The greeting is "Chào buổi sáng" before 12:00, "Chào buổi chiều" until 18:00, and then "Chào buổi tối", on the workspace's clock.
- Left out: "Quét HĐ", because no spec has receipt scanning. The fund's line follows S05.

## Consequences

- The overview layout and the dismissed suggestions do not follow the user to another browser.
- The balances of wallets are still summed as `int8` in the ledger; sums past its range would fail. This is older than S01 and stays a follow-up.
- The insights read many figures at once and without one snapshot, so a write in the same moment can leave two blocks a step apart until the next read.
