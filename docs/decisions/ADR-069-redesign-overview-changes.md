# ADR-069: Monthly changes, trend lines, and comparison chips

- Status: Accepted; [ADR-105](ADR-105-budget-calendar-month.md) counts the budget trend by calendar month.
- Date: 2026-12-04
- Supersedes: in [ADR-048](ADR-048-redesign-overview.md#what-is-shown-in-place-of-what-the-boards-draw), the month's net beside the total, the wallet card without a change, and the figure cards without comparisons and lines; in [ADR-065](ADR-065-redesign-wallets.md#departures-from-the-boards), that the changes wait

## Context

Run 8 of the [backend parts of the redesign](../specs/ui-redesign-backend.md#2-monthly-change-of-the-total-and-of-each-wallet) builds items 2 and 3: the monthly change of the total and of each wallet, and the trend lines and chips of the figure cards. It is an automatic run of the [program record](../specs/ui-redesign-backend-runs.md): each choice below is the one the plan recommended, or one taken while building.

## Decision

### The figures

`GET overview/insights` gains these; the lines of "Thu" and "Chi" take the last six months of `cashFlow`.

- `changes.total`: the day of last month that is today's day, or that month's last; the total of the counted wallets at its end; and what the total moved since. An opening balance counts from the start, as in the series of total assets. It is null when the workspace began after that day.
- `changes.wallets`: for every wallet, uncounted and archived ones too, what moved in and out of it since day 1, transfers and adjustments included. An entry dated later in the month counts, as it does in the balance.
- `income.previousTotal`: the income over the same days of last month.
- `trends.debt`: what was owed at the end of each of the last six months, none before the workspace, the last being what is owed now. A month end counts the live debts made by then, as [ADR-037](ADR-037-debts.md) works each out: what was owed at the start, less a card wallet's balance at that day, or less a loan's live payments up to it. A card's past therefore holds its charges too, and an edit of what is owed moves the past.
- `trends.budget`: what was left of the income, never below 0, in the open period and up to five before it that began on or after the workspace's first day, each as `GET budget` gives it: a closed one from its snapshot, any other as it counts now, one in its day of grace too. A period without a plan has no point.

### The total and the wallets

- Beside the total: a pill with an arrow and the percent to one decimal, rounded toward zero, then "+X ₫ so với dd/MM". Without anything held on that day there is no pill; without that day there is nothing. The pill of the month's net is gone.
- The same stands in the band of a phone, and on the total card of `/wallets`, where a phone leaves the amount out.
- Each wallet card ends its line of digits with "+12,4 tr tháng này". On `/wallets` it is the column "Thay đổi" from 1024px, and stands under the balance below; only a gain is colored.
- Nothing is shown while the figures load, after they fail, or for another month than the current one.

### The figure cards

- From 768px each card draws its last six points as a 76 by 30 line at the right of the figure, "Thu" in `success`, the others in `primary`; where a card is too narrow for both, the line goes under the figure. Under two points there is no line, and a phone draws none.
- "Thu" and "Chi" compare with the same days of last month: an arrow with the whole percent, then "so với T{m}"; under 1% "Gần bằng T{m}". More income and less spending are in `success`; the rest is plain, never red. The chip takes the place of the income sources, or of the share of income and the days left; with nothing to compare with, those stay.
- "Nợ còn lại" compares with the end of last month in short amounts, or says "Không đổi so với T{m}", beside its count of debts. Without any debt it draws no line and no chip.
- "Ngân sách còn lại" gets a line and keeps its pace badge.

### The follow-ups of run 7

- The line "Tháng {m} · đến {dd/MM}" of the cash flow keeps the device's day inside the month that was read.
- The lines of [ADR-065](ADR-065-redesign-wallets.md) and [ADR-043](ADR-043-ui-redesign-foundations.md) that describe the chart of total assets are marked.

### Departures from the boards

| Drawn | Built |
| --- | --- |
| "42% thu nhập" under "Chi" | The comparison that the spec asks for; the share where there is nothing to compare with |
| "Nợ còn lại" with its comparison alone | The count of debts stays beside it |
| Lines at one width | Under the figure where four cards leave no room beside it |

### Rejected

- **The figures in `GET overview`:** its answer stands in many tests, and the insights hold the rest.
- **Only payments for the past of a card:** its charges would be lost.
- **A red rise of spending:** spending is never red.
- **A line at 0 for a workspace without debt:** it would say nothing.

## Consequences

- The insights read more: the balances of two earlier days, and one budget view for each of up to six periods; a card debt adds a read of the balances for each month end.
- The last point of the lines of "Thu" and "Chi" counts up to today, while the figure above counts the whole month, as [ADR-068](ADR-068-redesign-overview-cash-flow.md#the-figures) splits them.
