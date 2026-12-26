# ADR-036: Goals and funds

- Status: Accepted; [ADR-052](ADR-052-redesign-goals.md) rebuilds the screens, and [ADR-105](ADR-105-budget-calendar-month.md) averages calendar months.
- Date: 2026-11-30
- Supersedes: parts of the [architecture spec](../specs/architecture.md#data), in the columns of `goals` and `goal_contributions`.

## Context

Slice 3 of [Phase 3](../specs/phase-3-financial-planning.md) builds requirement 4 and screen S05: the emergency fund, goals with a deadline, and auto-contribution. [ADR-032](ADR-032-budget-slice-1.md) settled that jars and envelopes are limits and never hold money, and the decision of 2026-11-29 settled that a wallet transfer is recorded only when money really moves or the user confirms it.

On 2026-11-30 the user asked for the rest of phase 3 to be built by recommendation, without further questions. Slice 3 is approved and these decisions are accepted under that instruction. The user did not review them item by item.

The slice is three changes: 3a the backend, 3b the screens that read, and 3c the forms and the money actions.

## Decision

### Where the money is

- **Each goal owns one wallet.** The amount saved is the balance of that wallet in the ledger. It is never stored on the goal, so editing or deleting a transfer on the transactions page changes the goal too.
- The goal wallet is any wallet that is not a credit card and that no other live goal uses. The owner picks one, or the same request creates one with a name, a type (cash, bank, or e-wallet), and an opening balance, which is the money already saved. A goal keeps its wallet for good.
- A contribution or a withdrawal is one transfer with `source` `transfer`, between the goal wallet and a wallet that the user picks. The budget, its savings jar, the pace, and the closed snapshots do not change (superseded in part by [ADR-095](ADR-095-savings-jar-counts-transfers.md): the savings jar and later snapshots count it). A transfer is not spending.
- The money of a contribution never comes from a credit card. A withdrawal may go to any wallet but the goal's own.
- A withdrawal is at most the amount saved, checked under a lock on the goal. A manual entry on the goal wallet is not limited, so the amount saved can fall below zero.
- Deleting a goal keeps its wallet and every transaction. There is no undo.

### Kinds and figures

- Two kinds: the **emergency fund**, at most one live one in a workspace, named "Quỹ khẩn cấp"; and **deadline goals**. The `long_term` kind of the architecture table is dropped, because no screen needs it.
- A deadline goal has a name, one of five looks (gift, book, plane, trending, home), a target, and a deadline month. A new or changed deadline is not before the current month.
- The emergency fund has a number of months, 1 to 12, with 6 as the start.
- **Average spending** is the average of the expenses of the last up to 3 complete budget periods that start on or after the day the workspace was created. The periods follow the workspace's schedule, with or without a plan, and come from the ledger, not from closed snapshots. A split counts with the part the workspace paid. With no such period, or no spending in them, the fund has no target.
- **Target** of the fund = months × average. **Runway** = saved ÷ average, rounded down to one decimal, so the screen never promises more than there is. The canvas sample (52 over 14.5) shows "3,6"; this rule shows "3,5".
- **Needed per month** = the amount left, divided by the months after the current one up to and including the deadline month, rounded up. From the deadline month on it is the whole amount left. The "Du lịch" sample of the canvas fits no formula and is not followed.
- **Status** of a deadline goal: "Đã đạt" when saved reaches the target; "Đúng hạn" when auto-contribution is on and its amount is at least the needed amount; otherwise "Cần góp thêm".
- **Projected month:** with auto-contribution on, the month of the last contribution it takes to reach the target, counting from the next one. **Months late** = how far that month is past the deadline.
- All money is integer đồng. An average and a needed amount are whole numbers.
- **Sums pass the cap of one entry.** A saved amount, a total, a period's spending, the average, the fund's target, and a needed amount travel as totals of up to 30 digits, as budget totals do ([ADR-032](ADR-032-budget-slice-1.md)), so no accepted entry can make the goals answer fail. The runway stops at 100 years.
- **Suggestion.** S05 shows one suggestion for a goal that is behind: its words in 3b, and its actions (raise the auto amount, or move the deadline) in 3c.

### Auto-contribution

- A goal may hold an amount, a day of the month (1 to 28), and a source wallet. Off keeps them, so one switch turns it on again. Turning it on is the owner's standing confirmation that the money moves.
- It makes **one transfer a month**, at 00:00 of that day in the workspace timezone.
- Turning it on, or changing the day, starts at the first such day of today or later, in a month that has no contribution of this goal yet. So no change makes two in one month, and dates that passed while it was off are skipped.
- Missed dates of a goal that stayed on are all created, at most 12 for each goal in a run; the next run goes on.
- One row of `goal_contributions` for each goal and due date makes a repeated or concurrent run create nothing twice, and a deleted transfer is not made again.
- A deadline goal that is already reached passes its date with no transfer. The emergency fund keeps contributing.
- The transfer is made even when the source wallet holds less than the amount: the ledger records what the owner set up.
- It is the goal module's own schedule, not a recurring rule. Recurring transfers stay out ([ADR-033](ADR-033-recurring-and-period-job.md)), and the rule screen of [ADR-035](ADR-035-recurring-rules-screen.md) does not change.

### Jobs and scoping

- The planning run of ADR-033 creates, for each workspace, the recurring transactions, then the contributions, then closes the due periods. A goal that fails does not stop the others.
- The goal module adds one query across workspaces that selects ids only, as [ADR-034](ADR-034-recurring-rules-backend.md#finding-due-work) allows for each module with due work.
- The period close does not wait for contributions, because a transfer is not spending and changes no snapshot.

### Module and API

- The `goal` module reads only `goals` and `goal_contributions`. Wallets, transfers, past spending, and the workspace's calendar come through exported services.
- `goals` holds the workspace, kind, name, look, target, deadline (the first day of its month), months, wallet, auto amount, auto day, auto source wallet, the next contribution date (set only while auto-contribution is on), a soft-delete time, and the creator. `goal_contributions` holds the goal, the due date, and the transaction of an auto-contribution.
- `GET /api/workspaces/:workspaceId/goals` returns the fund, the deadline goals with their figures, the totals, the basis of the average, and the 10 latest transfers into or out of goal wallets. `POST`, `PATCH /:goalId`, `DELETE /:goalId`, and `POST /:goalId/contributions` write. Every write but the delete answers with the new view.
- Members read. Only the owner writes, and anyone else gets `403`. A goal that is unknown, deleted, or of another workspace is `404`. A refused value is `400`; losing the race for a wallet or for the emergency fund is `409`.
- The figures are computed by pure functions in `packages/shared`.

### The screens (3b)

S05 follows the `S-Goals-Desktop` artboard and the `S-Goals-Mobile` artboard.

- One goal has its own route, `/goals/{goalId}`, on both layouts. The artboards draw it for a phone only, so a wide screen shows the same two blocks in a narrow column under the shell. On a phone it has its own header with back, and hides the shell header and the bottom bar.
- A whole card or row opens its goal. The fund opens from its heading, which covers its block.
- The subtitle says on which day the goals take their auto-contribution: that day when they share one, "vào ngày đã chọn mỗi tháng" when they differ, and nothing when none is on.
- The summary cards say the number of goals, and the number with auto-contribution on. The canvas's growth of this month and its source "từ lọ Tiết kiệm" are left out, because a jar holds no money.
- "Góp gần đây" names the other wallet of each transfer, marks a withdrawal, and has no "Tất cả" link, because no screen lists them all.
- The detail shows the source wallet where the artboard says "Lọ Tiết kiệm". The fund's detail shows the average spending in place of the needed amount.
- The suggestion is the goal behind with the nearest deadline. It leaves out "lấy thêm từ lọ Hưởng thụ".
- A percentage is rounded down, so the canvas samples can show one point less.
- States that the artboards do not draw: a labelled skeleton; "Không tải được mục tiêu. Vui lòng thử lại." with "Thử lại"; an empty screen, with its own words for a member; a block for a missing fund; "Chưa có mục tiêu nào có hạn."; "Chưa có lần góp nào."; "Cần ít nhất một kỳ chi tiêu trọn vẹn để tính số tháng." for a fund with no average; "Đã đủ {n} tháng" for a full fund; and "Không tìm thấy mục tiêu này." for an unknown goal.
- Above 6 months, the bar of the fund labels 0, the half, and the end.
- In 3b the auto switches were drawn but could not be moved, and no button wrote anything. 3c added them.
- The bar of a fund with no average stays, empty, and its detail draws a ring with no percentage.

### The owner's actions (3c)

**Entry points.** "Tạo mục tiêu" in the header (an add button on a phone). The empty screen offers "Tạo quỹ khẩn cấp", as does the block of a missing fund. On a wide screen the fund card has "Góp thêm" and "Sửa mục tiêu"; the phone's fund block has no button, as drawn. The detail has "Rút ra", "Góp thêm", and a pencil that opens the edit form, on both layouts. A member sees no button, and the switches cannot be moved.

**The goal form** is the bottom sheet of the other forms, on both layouts, titled "Tạo mục tiêu", "Sửa mục tiêu", "Tạo quỹ khẩn cấp", or "Sửa quỹ khẩn cấp".

- A goal has "Tên", "Biểu tượng" (five looks), "Số tiền mục tiêu", and the deadline as a month and a year, because not every browser has a month field. A new goal starts a year ahead. The fund has "Số tháng chi tiêu".
- "Giữ tiền ở" lists the free wallets and "Ví mới", which asks for a name, a type, and "Số đã có" (empty means none). A saved goal shows its wallet and cannot change it.
- "Tự góp" is a switch with "Bật nghĩa là bạn xác nhận số tiền này được chuyển thật mỗi tháng.", then the amount, the day, and "Lấy từ ví". Turning it off keeps what was set.
- Only what changed is sent. "Xóa mục tiêu" asks in a dialog, "Xóa mục tiêu “{tên}”?", "Ví và các giao dịch đã ghi vẫn giữ nguyên.", with no undo.

**Adding and withdrawing.** A sheet with "Số tiền" and "Từ ví" or "Về ví", the auto-contribution's wallet first. The transfer is dated now; the sheet says it can be edited on the transactions page. A withdrawal above the amount saved is refused in the sheet, and an empty goal cannot be withdrawn from.

**One click.** A card's switch turns auto-contribution on or off at once; with nothing set yet, it opens the form with the switch on and the needed amount. "Tăng tự góp" sets the auto amount to the needed amount and turns it on, or opens the form when there is no source wallet yet. "Lùi hạn" sets the deadline to the projected month, and shows only when that is later than the deadline.

**Messages.**

| Case | Message |
| --- | --- |
| Name | "Nhập tên mục tiêu, tối đa 100 ký tự." |
| Target | "Nhập số tiền mục tiêu lớn hơn 0." |
| Deadline before this month | "Hạn không được trước tháng này." |
| Goal wallet | "Chọn ví giữ tiền." |
| New wallet's name | "Nhập tên ví, không có dấu phẩy." |
| Money already saved | "Số đã có không hợp lệ." |
| Auto amount | "Nhập số tiền tự góp lớn hơn 0." |
| Auto source | "Chọn ví để lấy tiền, khác ví giữ tiền." |
| Amount of a transfer | "Nhập số tiền lớn hơn 0." |
| Withdrawal above saved | "Chỉ rút được tối đa {số}." |
| `409` | "Ví này đã dùng cho mục tiêu khác, hoặc quỹ đã có." |

Any other API error uses the message of the other screens. A one-click change that fails shows its message in a notice with "Thử lại".

A card is a little taller than the artboard, because its switch has a 44px target.

## Consequences

- A user needs one wallet for each goal, and cannot save for a goal in a wallet that is also used for daily spending without it counting as saved.
- A goal can be created with a new wallet, although the web app has no other form that creates one.
- A transfer made by hand into a goal wallet counts as a contribution, because the balance is what counts.
- A new workspace sees no emergency target until one whole budget period has passed since it was created.
- RLS is still deferred ([ADR-013](ADR-013-workspace-isolation-rls.md)); its policies must cover both goal tables.

## Rejected

- **A contribution ledger for each goal over shared wallets:** it copies facts of money that the ledger already holds, misses transfers made elsewhere, and needs a starting amount.
- **A virtual amount with no transfer:** the spec asks for a wallet transfer.
- **Recurring rules for auto-contribution:** it would change the rule model and its screen, and add recurring transfers.
- **Averages from closed snapshots only:** a workspace without a plan would have none.
- **Averaging 3 periods whether or not the workspace existed:** empty periods would give a new user a tiny target.
