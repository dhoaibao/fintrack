# ADR-048: Redesign of the overview

- Status: Accepted; [ADR-058](ADR-058-redesign-followups.md) keeps the four figure cards under a failed read and orders the placeholders. [ADR-084](ADR-084-navigation-by-task.md) moves search and the bell of the wide header into the side.
- Date: 2026-12-03
- Supersedes: the layout of S01 and the colors and the picked label of its category bar in [ADR-039](ADR-039-overview.md); the shell row of [ADR-047](ADR-047-redesign-app-shell.md#search-and-the-bell-until-a-screen-draws-them) on `/`.

## Context

Part 4 of the [redesign](../specs/ui-redesign.md) rebuilds S01 and "Tùy chỉnh". The boards draw figures that the API cannot give, parts of part 13, and a cash-flow chart where the product has a chart of total assets. This run is one of the automatic runs of the [record](../specs/ui-redesign-runs.md): each choice below is the one the plan recommended.

## Decision

### The screen

- It stands in `RedesignScope` on `bg`, up to 1136px, with the breakpoints 768px and 1280px. Only the overview and "Tùy chỉnh" take the new look; the form, quick add, and the notification list that it opens keep theirs until their parts.
- From 768px its header holds the date, the greeting, the current month as a label, "Tùy chỉnh", search, the bell, "Nhập AI", and "Thêm giao dịch". On a phone a band holds the account, the greeting, search, the bell, the total, and "Nhập AI", "Chuyển ví", and "Định kỳ". The row of the shell is not drawn on `/`; a shell context gives the screen the palette and the bell.
- The hero actions "Thêm" and "Chuyển" of the wide screen are gone, as drawn. A transfer is the "Chuyển ví" kind of the form.
- From 768 to 1279px the wallet and figure cards stand two to a row, and the side column under the main one.

### What is shown in place of what the boards draw

| Drawn | Built |
| --- | --- |
| Cash-flow chart | The chart of total assets in its place and card, "6T" or "1N" (superseded by [ADR-068](ADR-068-redesign-overview-cash-flow.md), which builds cash flow) |
| Percent and "so với 01/11" beside the total | The month's net with its arrow and "tháng này" (superseded by [ADR-069](ADR-069-redesign-overview-changes.md), which builds them) |
| Wallet card with a sub-label, card digits, and a change | Initial, name, type, and balance; the color follows the type: bank indigo, e-wallet magenta, cash teal, credit slate (the digits and the color by type are superseded by [ADR-065](ADR-065-redesign-wallets.md), the change by [ADR-069](ADR-069-redesign-overview-changes.md)) |
| Month stepper | The current month alone: other months need reads the overview lacks |
| Four figure cards with comparisons and trend lines | Income with its sources, spending with its share of income, what is left of the budget with its pace and the amount a day, what debts still owe (superseded by [ADR-069](ADR-069-redesign-overview-changes.md#the-figure-cards), which adds the comparisons and lines) |
| Suggestion actions that write or filter, "Nhắc tôi sau" | The product's button to the subject and "Để sau" |
| "Góp mục tiêu" | Nothing: it needs a goal chosen first |

Hidden until they have data or rules: "Quản lý ví", "Thêm ví", "Lịch", "Chi tiết", the drag handles of "Tùy chỉnh", the comparison of each category with the month before, and the card of a new account ("Quản lý ví" and "Thêm ví" are superseded by [ADR-065](ADR-065-redesign-wallets.md), the comparison of each category by [ADR-068](ADR-068-redesign-overview-cash-flow.md#the-remark), which draws it as one remark, and the card of a new account by [ADR-083](ADR-083-redesign-getting-started.md)).

### What changes in how the product shows things

- The jar tiles are rows of one budget card: amounts, a bar, the mark of an even pace, and the pace in words. The percent used and "còn lại để tiêu" are no longer written; the pace line and the amounts say them.
- A part of the category bar takes the tint of its category, as its row does, in place of the chart colors. Every row lists its share and amount, so the dark label that followed a picked part is gone.
- The rows of "Giao dịch gần đây" can be narrowed to "Chi", "Thu", or "Chuyển ví" among the rows already read; a narrowed day shows no net.
- The wallet row and the figures under the total load as bare placeholders in their places. Any other block that loads says "Đang tải…", one that failed "Không tải được khối này" with "Thử lại", under its own title.
- "Tùy chỉnh" gains "Khôi phục mặc định" from 768px, which shows every block. The stored choice keeps its key and shape.

## Consequences

- A phone does not read the debts: it draws no figure of them.
- With more than four wallets the cards take another row, and a phone swipes through them.
- The category colors of S01 and the chart colors of F06 no longer agree; later charts decide with their screens.
