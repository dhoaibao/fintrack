# ADR-068: Cash flow on the overview, and spending beside last month

- Status: Accepted
- Date: 2026-12-04
- Supersedes: in [ADR-039](ADR-039-overview.md#the-screen-5d), the chart of total assets; in [ADR-048](ADR-048-redesign-overview.md#what-is-shown-in-place-of-what-the-boards-draw), that this chart stands where the boards draw cash flow, and that the comparison of each category with the month before is hidden

## Context

Run 7 of the [backend parts of the redesign](../specs/ui-redesign-backend.md#1-cash-flow-chart) builds items 1 and 4: the cash-flow chart, and spending by category against last month. It is an automatic run of the [program record](../specs/ui-redesign-backend-runs.md): each choice below is the one the plan recommended, or one taken while building.

## Decision

### The figures

- `GET overview/insights` gains `cashFlow`: the income and the spending of each month of the asset series, oldest first, at most 12 and none before the workspace, summed on the workspace's clock.
- A month holds the kinds income and expense of every wallet, uncounted and archived ones too. Transfers, balance adjustments, and deleted rows are in neither.
- The current month runs to today. An entry dated after today stands in "Thu" or "Chi" of the month and in the categories, and enters the chart on its own day.
- Each spending category gains `previous`: what it took, with its children, over the same days of last month.
- `assets` stays in the answer, unchanged, and the web no longer reads it.

### The chart

- "Dòng tiền" takes the place of the chart of total assets, from 768px; a phone draws no chart, as before. The card is written in `assets-chart.tsx`, which keeps its name.
- A pair of bars for each month, "Thu" in `primary` and "Chi" in `warning`, as [F06](../DESIGN.md#f06-charts) describes; the highest bar of the shown months is the full one.
- "3T", "6T", and "1N", "6T" first. A history shorter than the range shows the months there are, and the subtitle and the sums count those.
- Over the bars: the sums of the range, "Tỉ lệ tiết kiệm" to one decimal, rounded down, and the current month up to today. Without income there is no rate.
- Each month is a strip to point at, focus, or tap, which floats its name, "Thu", and "Chi".
- When the shown months hold neither, "Chưa có khoản thu hay chi nào." stands for them, and the range stays.

### The remark

Under the rows of "Chi theo danh mục", also in the opened row of a phone: "{name} tăng {p}% so với cùng kỳ T{m}". It names the category whose spending rose the most in đồng, among those that took something in the same days of last month and rose by 1% or more; equal rises go by name, and the percent is rounded down. With none, there is no remark. The badge of the total's change stays, and `category_up` keeps comparing with the average of three periods.

### Departures from the boards

| Drawn | Built |
| --- | --- |
| A dashed grid with a scale in millions, and "· đơn vị triệu đồng" | A baseline alone, as F06 draws the charts of S01; the figures are written and pointed at |
| Figures of the whole history | The months since the workspace began, which for a new one is one |
| "Chi tiết" on the categories | Hidden still: there is no screen of categories |

### Rejected

- **A route of its own for the cash flow:** the overview would make one more read for the same screen.
- **Dropping `assets` now:** it rewrites the tests of the series of earlier runs for no change on a screen.
- **The largest percent in the remark:** a small base would win.
- **A new category named by its amount:** no board or spec gives the words.

## Consequences

- The chart of total assets is gone; total assets stand above it as before. Run 8 builds the change of the total and of each wallet.
- `assets` and the name of `assets-chart.tsx` wait for a later cleanup; removing or renaming the file needs the user's approval.
