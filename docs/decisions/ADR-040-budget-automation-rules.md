# ADR-040: The automation rules of the budget

- Status: Superseded by [ADR-105](ADR-105-budget-calendar-month.md), which removes the payday split and the leftover move.
- Date: 2026-12-02
- Supersedes: the last paragraph of the Decision of [ADR-033](ADR-033-recurring-and-period-job.md), which left the payday split and the leftover move unbuilt and the S04 automation block hidden. The 85% alert stays with [ADR-038](ADR-038-notifications.md).

## Context

Requirement 2 of [Phase 3](../specs/phase-3-financial-planning.md) lists three automation rules, each of which can be turned on or off: on payday, split income into the jars; alert when a jar is over 85%; at the end of the period, move the leftover to the savings jar. The alert is built (ADR-038). This ADR settles the other two, as slice 6.

[ADR-032](ADR-032-budget-slice-1.md) and the decisions of 2026-11-29 hold two rules that bind this slice: a jar is a limit and not a wallet, and a transfer between two wallets is recorded only when money really moves between them or the user confirms it. [ADR-033](ADR-033-recurring-and-period-job.md) notes that a split writes the plan, which stays frozen while an ended period is open, and that the leftover move needs a decision of its own.

On 2026-11-30 the user asked for the rest of phase 3 to be built by recommendation, without further questions. These decisions are accepted under that instruction. The user did not review them item by item.

## Decision

### The two switches

- `budget_plans` gets two booleans, `split_on_payday` and `suggest_leftover`, both off for every plan, so no plan changes until its owner turns a rule on. It also gets two dates, `split_period_start` and `leftover_period_start`, that say for which period each rule last ran.
- `GET /budget/automation` gives both switches, the period the split last ran for, and the leftover offer. Any member reads it.
- `PATCH /budget/automation` takes either switch or both and writes only the ones it is sent, under the budget lock, so that it never puts back a value that was read earlier. Only the owner writes. Like every write to the plan, it moves the plan's revision.
- `BudgetView` does not change. The overview and the notifications read it, and neither needs the switches.

### Payday split: it changes the plan, not the ledger

- The planning run does it for each workspace after the close and before the notifications. The order is now: recurring, goal contributions, close, split, notify.
- It runs only when the switch is on, the method is the 6 jars or 50/30/20 (the two whose limits come from the income), and no ended period is still open. The close waits a day of grace after a period ends, so the split comes the day after payday at the earliest, or at once when the owner closes the period by hand. A split on the first day would put the new salary in the income of the ended period's snapshot.
- It sets the income of the plan to the sum of the income entered in the category "Lương" in the open period, from its first day to today. The jar limits follow, because they are shares of the income. The sum is read in the same transaction under the budget lock. It writes nothing when the sum is 0 or above the largest single amount.
- It sets `split_period_start` to the period, so it runs once for each period. A salary that comes later in the same period, and an income the owner types after the split, are not followed.
- It writes no transaction and no wallet, and changes no closed period and no limit that was typed by hand.
- A salary paid before the first day of the period belongs to the earlier period and is not split.
- Turning the switch on in the middle of a period lets the next run set the income from the salary already there, over a figure the owner typed.

### Leftover: a suggestion, and a transfer only on confirmation

- The offer is for the newest closed period only: its frozen income less its frozen spending total, when above 0 (superseded in part by [ADR-095](ADR-095-savings-jar-counts-transfers.md): less what it set aside too). It is shown as a total of up to 30 digits.
- The owner confirms with `POST /budget/leftover`: the period, an amount, and two different wallets. Under the budget lock it requires that the switch is on, that the period is the newest closed one, that it was not moved already, that the amount is above 0 and no more than the leftover, and that the wallets pass the checks of a manual transfer. It then records one transfer, source `transfer`, dated now, titled "Chuyển sang Tiết kiệm" as S01 draws it, and sets `leftover_period_start`. The offer is gone after that.
- A second confirmation, one made at the same time, and one for an older period answer 409 and write nothing. A larger amount or a wallet of another workspace answers 400. The owner may move less than the leftover, once.
- The confirmation carries no revision. The offer comes from a snapshot that never changes, while the planning run moves the revision whenever it closes a period or splits an income, which would make a valid confirmation fail.
- The move changes no limit, no mapping, and no snapshot.

### The screen

S04 shows the block "Quy tắc tự động" at the end, on both layouts, for the open period only. The `S-Budget-Desktop` artboard draws three rows and the `S-Budget-Mobile` artboard none, so the phone takes the same rows.

- The split row has a switch. It is shown only for the 6 jars and 50/30/20, and says "6 lọ" or "3 nhóm".
- The 85% row is a link to the notification settings, because that switch is personal to each member and not the plan's.
- The leftover row has a switch, and for the owner the offer "Kỳ {ngày}–{ngày} còn dư {số}", which opens the sheet "Chuyển tiền dư" with the amount and the two wallets.
- A member sees the switches that cannot be moved, and no offer.

Where it differs from the artboard:

- The subtitle of the leftover row is "Gợi ý khi kỳ đóng, chỉ chuyển khi bạn xác nhận", not "Chạy lúc 23:59 ngày cuối tháng", because nothing runs by itself.
- The artboard's jar cards say "Tự chuyển ngày lương" and "Đã chuyển đủ trong tháng". A payday transfer into a savings jar is not built; S04 keeps saying "Lọ để dành · đủ" or "chưa đủ".
- The 85% row has no switch of its own.

### Rejected

- **A transaction or a wallet for each jar** when splitting: against [ADR-032](ADR-032-budget-slice-1.md).
- **Splitting on each salary write:** [ADR-038](ADR-038-notifications.md) rejected a check on every write, and it would tie the transaction module to the budget.
- **Splitting during the day of grace,** and **following a later salary in the period:** the first puts income in an ended period's snapshot; the second needs another stored amount to tell the split's income from the owner's own.
- **Splitting for envelopes and zero-based:** their limits do not come from the income, and a zero-based plan could fail its check for a draft.
- **The split on by default:** existing plans would change with no action by the owner.
- **A transfer by itself at the end of the period,** as the artboard's 23:59 implies: the leftover is income less spending of the plan, not money in a wallet, so the transfer could record money that does not exist.
- **Taking the switch as the owner's confirmation,** as [ADR-036](ADR-036-goals-and-funds.md) does for auto-contribution: that money is in the goal's source wallet by choice of the owner, and this is not.
- **Carrying the leftover into the next limit of a savings jar:** it moves nothing, and a savings jar has no pace.
- **Recording the move through the goal contribution:** the goal module imports the budget module, and that route has no guard of once for each period.
- **The leftover as the sum of the jars not used up:** it depends on the method and leaves out spending that is not mapped.
- **A table of moves:** one date on the plan is enough while only the newest closed period is offered.
- **The switches in `BudgetView`,** a revision on the confirmation, a stored "Bỏ qua", and a suggestion on S01: each adds a change to other screens or a route for what a switch does already. [ADR-039](ADR-039-overview.md) fixes the suggestions of S01.

## Consequences

- An older closed period that was not moved is no longer offered once a newer one closes. Only the newest is.
- A salary paid in two parts is split from the part that came first, until the owner edits the income.
- A salary entered under another category name than "Lương" is not found, as for S08.
- The split sets the income once for each period. The income of the next period is set again by its first run.
- There is no push notification for either rule; those wait for the phase 4 PWA.
