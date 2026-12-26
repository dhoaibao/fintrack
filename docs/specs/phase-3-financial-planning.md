# Phase 3: Financial planning

Status: draft

Since 2026-12-26 the budget counts a calendar month: [ADR-105](../decisions/ADR-105-budget-calendar-month.md) replaces everything below about a period's start day, closing a period, the payday split, and the leftover. Those parts stay as the record of what was built before, marked where they are criteria.

## Goal

Turn FinTrack from a ledger into a planning tool: allocate income by the method the user chooses, show whether spending is ahead of or behind plan, track goals and the emergency fund, and suggest the debt repayment order that costs the least interest.

References:

- Design: S01 (full), S04, S05, S06, S08 (method selection), F03, F06.
- Architecture: [architecture.md](architecture.md).
- Decisions: [ADR-002](../decisions/ADR-002-money-and-tenancy.md), [ADR-032](../decisions/ADR-032-budget-slice-1.md) (slice 1: limits without wallets, periods, mapping).
- Start condition: phase 2 is `implemented`.

## Settled on 2026-11-29

These were open in this draft and are now decided; the rest of the draft stands.

- **Buckets are limits, not wallets.** A jar or envelope holds a limit. Splitting income into jars and covering an envelope from "Khác" adjust the plan only. A transfer between two wallets is recorded, with `source` `transfer`, only when money really moves between them or the user confirms it.
- **Period and pace** (replaced by [ADR-105](../decisions/ADR-105-budget-calendar-month.md), except how the pace counts days). The period boundary keeps `month_start_day` within 1–28, and an existing workspace keeps day 1 until the user confirms a payday. Pace counts days elapsed including today, as the S04 example does, and a changed start day applies at once ([ADR-086](../decisions/ADR-086-budget-start-day-applies-now.md)). Closing a period freezes its budget snapshot, and a transaction that arrives late does not reopen it or rerun a transfer.
- **Switching method mid-period.** The open period is regrouped under the new method, each method keeps its own category mapping, and categories with no mapping are shown as their own line. Closed periods and the transactions themselves do not change.
- **S08 entry** (the income is ticked, not typed, since [ADR-105](../decisions/ADR-105-budget-calendar-month.md)). S08 opens from `/budget` when the workspace has no plan, prefilled from an income transaction in a salary category, with manual entry as the fallback on both layouts. An envelope groups categories rather than naming each category.

## Slices

Each slice is its own change, except slices 2 to 4, which are three each, and slice 5, which is four. Slices 1 to 6 are approved. Approving a slice approves only what its entry and its section below cover.

1. **Budget by hand, S08 and S04:** the period, the four methods, the mapping, the pace line, covering an envelope from "Khác", and a period close by hand. Built with [ADR-032](../decisions/ADR-032-budget-slice-1.md).
2. **Recurring transactions and the period job:** RRULE rules, `source` `recurring`, and the jobs that create due transactions and close a period. Approved on 2026-11-30, to be built with [ADR-033](../decisions/ADR-033-recurring-and-period-job.md).
3. **Goals and funds, S05:** the emergency fund's runway, goals with a deadline, and auto-contribution as a wallet transfer. Approved on 2026-11-30, to be built with [ADR-036](../decisions/ADR-036-goals-and-funds.md).
4. **Debts, S06:** the three kinds, the repayment order, and recording a payment. Approved on 2026-11-30, to be built with [ADR-037](../decisions/ADR-037-debts.md).
5. **Notifications and the full S01:** the 85% alert, due reminders, the 12-month chart, and one suggestion. Approved on 2026-11-30, to be built with [ADR-038](../decisions/ADR-038-notifications.md).
6. **The other automation rules** of requirement 2: splitting the salary into jars and moving the leftover to savings. Approved on 2026-12-02, to be built with [ADR-040](../decisions/ADR-040-budget-automation-rules.md).

### Slice 2

Approved on 2026-11-30. [ADR-033](../decisions/ADR-033-recurring-and-period-job.md) and [ADR-034](../decisions/ADR-034-recurring-rules-backend.md) hold the behavior. It takes the recurring and period close parts of requirement 3. None of the automation rules in requirement 2 is in it, and neither are the other jobs of requirement 3 or recurring transfers.

- **2a:** the worker and the period close job. Built, with the choices in the [2a amendment of ADR-033](../decisions/ADR-033-recurring-and-period-job.md#amendment-what-2a-settled). The close job is gone since [ADR-105](../decisions/ADR-105-budget-calendar-month.md).
- **2b:** recurring rules in the backend, their API, the creation job, the `recurring` source, and the "Định kỳ" (recurring) tag. Built, with the choices in [ADR-034](../decisions/ADR-034-recurring-rules-backend.md).
- **2c:** the screen that manages rules. Its design is accepted in [ADR-035](../decisions/ADR-035-recurring-rules-screen.md). Built.

Acceptance criteria of the slice, numbered apart from those of the phase:

| Criterion | Change | Evidence |
| --- | --- | --- |
| **S2-AC-1:** running the creation job twice, one run after the other or both at once, leaves one transaction for each rule and date. This covers phase AC-4. | 2b | Integration test |
| **S2-AC-2:** after missed runs, the next ones create every missed date. A paused date and a deleted transaction are not created. | 2b | Integration test |
| **S2-AC-3:** an RRULE outside the supported parts, a monthly rule without a day, a yearly rule starting on 29 February, or a start date in the past gets a validation error. Month ends and February expand correctly. | 2b | Unit and integration tests |
| **S2-AC-4** (replaced by [ADR-105](../decisions/ADR-105-budget-calendar-month.md)): a period that is due to close gets exactly one snapshot, equal to what a manual close would freeze. A closed period stays as it is, also after a late entry. | 2a | Integration test |
| **S2-AC-5** (replaced by [ADR-105](../decisions/ADR-105-budget-calendar-month.md)): several open periods close oldest first, and plan changes work after the last one. | 2a | Integration test |
| **S2-AC-6** (replaced by [ADR-105](../decisions/ADR-105-budget-calendar-month.md)): one full period of real data closes without editing the database. This is how slice 2 serves phase AC-6. | 2a | The user confirms it on their own data |
| **S2-AC-7:** a transaction with source `recurring` shows the "Định kỳ" tag as designed. | 2b | Component test, and comparison with `S-Tx-Desktop` and `S-Tx-Mobile` |
| **S2-AC-8:** on both layouts the owner creates, edits, pauses, resumes, and deletes a rule on the screen of ADR-035, and a member can only read. | 2c | Component and browser tests |

### Slice 3

Approved on 2026-11-30. [ADR-036](../decisions/ADR-036-goals-and-funds.md) holds the behavior. It takes requirement 4, the auto-contribution job of requirement 3, and S05.

- **3a:** the goal module, its tables, API, and contribution job. Built.
- **3b:** the S05 screens that read. Built.
- **3c:** the forms and the money actions. Built.

All the criteria below pass with the evidence named: S3-AC-5 by screenshots of the browser tests against the artboards, with the artboards' figures answered by the test, because a new workspace has no past period.

Acceptance criteria of the slice:

| Criterion | Change | Evidence |
| --- | --- | --- |
| **S3-AC-1:** the runway of the emergency fund comes from the average spending of up to 3 past months. This covers phase AC-5. | 3a | Unit and integration tests |
| **S3-AC-2:** the needed amount per month, the status, and the projected month of a deadline goal follow ADR-036. | 3a | Unit tests |
| **S3-AC-3:** the owner writes goals and moves money, a member only reads, and another workspace sees nothing. | 3a | Integration test |
| **S3-AC-4:** repeated or concurrent runs make one transfer for each goal and due date. | 3a | Integration test |
| **S3-AC-5:** S05 matches its artboards at 1440px and 390px, apart from the deviations in ADR-036. | 3b, 3c | Comparison in a browser |
| **S3-AC-6:** on both layouts the owner creates, edits, and deletes goals, and adds and withdraws money. | 3c | Component and browser tests |

### Slice 4

Approved on 2026-11-30. [ADR-037](../decisions/ADR-037-debts.md) holds the behavior. It takes requirement 5 and S06; the due reminders come with slice 5.

- **4a:** the debt module, its tables, the API, and the simulation. Built.
- **4b:** the S06 screens that read. Built.
- **4c:** the forms and the money actions. Built.

Acceptance criteria of the slice:

| Criterion | Change | Evidence |
| --- | --- | --- |
| **S4-AC-1:** on the S06 sample, Avalanche costs less interest than Snowball and is debt-free no later. This covers phase AC-3. | 4a | Unit test |
| **S4-AC-2:** the amount owed follows the card wallet or the loan's payments, also after one is deleted. | 4a | Integration test |
| **S4-AC-3:** the owner writes debts and records payments, a member only reads, and another workspace sees nothing. | 4a | Integration test |
| **S4-AC-4:** S06 matches its artboards at 1440px and 390px, apart from the deviations in ADR-037. | 4b, 4c | Comparison in a browser |
| **S4-AC-5:** on both layouts the owner adds, edits, pays, and deletes debts, and changes the strategy and the extra amount. | 4c | Component and browser tests |

### Slice 5

Approved on 2026-11-30. [ADR-038](../decisions/ADR-038-notifications.md) holds the notification behavior. It takes requirements 6 and 7, the 85% alert of requirement 2, and the reminder of requirement 5.

- **5a:** the notification module, its tables, the checks in the planning run, email, and the API. Built.
- **5b:** the bell, the list, and the notification settings. Built.
- **5c:** the figures and the suggestions of S01 ([ADR-039](../decisions/ADR-039-overview.md)). Built.
- **5d:** the S01 screens. [ADR-039](../decisions/ADR-039-overview.md) lists where they differ from the artboards. Built.

Acceptance criteria of the slice:

| Criterion | Change | Evidence |
| --- | --- | --- |
| **S5-AC-1:** a bucket over 85% and a debt due within 3 days each notify each member once, as their switches allow. | 5a | Unit and integration tests |
| **S5-AC-2:** email goes only to verified members, a failed send is tried again, and no test sends real email. | 5a | Integration test |
| **S5-AC-3:** on both layouts a member reads notifications and switches each type on or off. | 5b | Component and browser tests |
| **S5-AC-4:** S01 shows its figures and one suggestion, and blocks can be hidden. | 5c, 5d | Integration, component, and browser tests |
| **S5-AC-5:** S01 matches its artboards at 1440px and 390px, apart from recorded deviations. | 5d | Comparison in a browser |

### Slice 6

Replaced by [ADR-105](../decisions/ADR-105-budget-calendar-month.md), which removes both rules and with them S6-AC-1 to S6-AC-7.

Approved on 2026-12-02. [ADR-040](../decisions/ADR-040-budget-automation-rules.md) holds the behavior. It takes the two automation rules of requirement 2 that slices 2 to 5 left out. It is one change.

Acceptance criteria of the slice:

| Criterion | Evidence |
| --- | --- |
| **S6-AC-1:** with the split on, no ended period open, and a salary in the open period, one planning run sets the plan income to it and a second run changes nothing; no transaction is written. | Integration test |
| **S6-AC-2:** the run leaves the plan when the switch is off, the method is envelopes or zero-based, an ended period is open, the period has no salary, or the sum passes the cap of one amount. | Integration test |
| **S6-AC-3:** a member reads the switches, the owner changes one at a time, a member cannot, and another workspace sees nothing. | Integration test |
| **S6-AC-4:** the offer is the leftover of the newest closed period, and is gone when off, at 0 or less, or once moved. | Integration test |
| **S6-AC-5:** the owner's confirmation writes one transfer, once, and a replay, a concurrent one, an older period, a larger amount, or a foreign wallet writes nothing. | Integration test |
| **S6-AC-6:** on both layouts the owner turns the rules on, closes a period, and moves the leftover; a member cannot. | Component and browser tests |
| **S6-AC-7:** the S04 block matches its artboard at 1440px, apart from the deviations in ADR-040. | Comparison in a browser |

### State of the acceptance criteria on 2026-12-26

Every slice is built, and the budget is rebuilt on calendar months. The user dropped AC-6 on 2026-12-25 and will accept the phase after trying the new budget. The Status line above stays `draft` until then, and no agent run sets it to `implemented`.

| Criterion | State | Evidence |
| --- | --- | --- |
| **AC-1:** pace formula | Met | `packages/shared/src/budget.spec.ts`: the start, middle, and end of a February, and the bounds of a leap one |
| **AC-2:** switching methods keeps every transaction | Met | `apps/api/test/integration/budget.int-spec.ts`: a switch regroups spending and leaves the unmapped lines as they were |
| **AC-3:** Avalanche costs less than Snowball | Met | `packages/shared/src/debt.spec.ts` on the S06 sample (S4-AC-1) |
| **AC-4:** the recurring job runs twice without duplicates | Met | the recurring creation integration tests (S2-AC-1) |
| **AC-5:** the emergency fund's runway from 3 months | Met | `packages/shared/src/goal.spec.ts` |
| **AC-6:** a full period closes on real data without editing the database | Dropped | Nothing closes any more ([ADR-105](../decisions/ADR-105-budget-calendar-month.md)) |
| **AC-7:** S01, S04, S05, and S06 match their artboards | Met, with recorded deviations | Browser comparisons in [ADR-036](../decisions/ADR-036-goals-and-funds.md), [ADR-037](../decisions/ADR-037-debts.md), and [ADR-039](../decisions/ADR-039-overview.md); S04 in slice 1, and since [ADR-105](../decisions/ADR-105-budget-calendar-month.md) by `docs/DESIGN.md`, which has no artboard for the new cards |

## Requirements

### 1. Budget periods and methods (module `budget`, screens S04, S08)

- **Budget month:** one calendar month in the workspace's timezone, always live ([ADR-105](../decisions/ADR-105-budget-calendar-month.md)).
- **4 methods**, switchable at any time, with spending data unchanged:
  - **6 jars:** 55 / 10 / 10 / 10 / 10 / 5: "thiết yếu" (essentials), "tiết kiệm" (savings), "giáo dục" (education), "hưởng thụ" (enjoyment), "tự do tài chính" (financial freedom), "cho đi" (giving). The percentages are editable and must total 100%.
  - **50/30/20:** needs, wants, savings and debt repayment.
  - **Envelopes:** one envelope with a limit for each category group.
  - **Zero-based:** allocate until 0 ₫ is left unassigned; show the unallocated amount, or what was allocated beyond the income.
- **Jars containing envelopes:** for example, the essentials jar contains "Tiền nhà" (housing), "Ăn uống" (food), "Hóa đơn" (bills), "Di chuyển" (transport), and "Khác" (other). Categories attach to jars through `bucket_categories`.
- **Income:** the income transactions of the month, all ticked until the owner unticks one; the month before stands in, marked provisional, until the first ticked one.
- **First-time method selection screen (S08):** the income to tick, the four methods, and the amount for each jar on one screen.

### 2. Spending pace

- **Formulas:**
  - `pace = days elapsed in the month / total days in the month`.
  - `expected spend = plan × pace`.
- **Status of each jar or envelope:**
  - On pace when spent ≤ expected spend.
  - Ahead of pace when spent exceeds expected spend.
  - Over plan when spent > plan.
- **Saving jars** ("Tiết kiệm", savings; "Tự do tài chính", financial freedom) have no pace: they are only fully transferred or not.
- **Explanation:** always show a line of text, for example "Còn dư 2,33 tr so với nhịp" (2.33 million under pace) or "Vượt nhịp 106.000 ₫" (106,000 ₫ over pace). The top of S04 has a "Nhịp là gì?" (what is pace?) box.
- **Envelope over plan:** suggest covering it from the "Khác" (other) envelope in the same jar; the user clicks to confirm.
- **Alert** when a jar is more than 85% used, which each member turns on or off. The payday split and the leftover move are removed ([ADR-105](../decisions/ADR-105-budget-calendar-month.md)).

### 3. Recurring transactions and background jobs

- `recurring_rules` use RRULE syntax: salary, rent, electricity, Netflix, and so on.
- The worker uses pg-boss to create transactions that are due, with source `recurring`; a transaction already created is not created again.
- Jobs: create recurring transactions, auto-contribute to goals, send debt due reminders, send jar alerts.

### 4. Goals and funds (module `goal`, screen S05)

- **Emergency fund:**
  - The target is 6 × the average spending of the last 3 months (the number of months is editable).
  - Displayed as months of runway, for example 3.6 / 6 months.
- **Goals with a deadline** (Tết, laptop, travel):
  - Calculate the "needed per month" amount to meet the deadline.
  - Statuses: "Đúng hạn" (on schedule), "Cần góp thêm" (needs more contributions).
- **Auto-contribution:** an amount and a day of the month; a contribution is a wallet transfer from the savings jar to the goal.
- **Suggestions when a goal is behind:** increase the auto-contribution or push back the deadline.

### 5. Debts (module `debt`, screen S06)

- **Debt types:** credit card (limit, statement date, due date), installment loan, loan from an acquaintance.
- **Interest:** stored in basis points. Credit card interest applies only when the balance is not paid in full before the due date.
- **Simulation:** Avalanche (highest interest first) and Snowball (smallest debt first) with the same monthly payment (minimums plus extra).
  - Results: debt-free date, total interest, repayment order, interest saved.
- **Chart:** projected balance declining month by month until the debt-free date.
- **Priority reason:** the top debt has a tag "Trả trước · lãi cao nhất" (pay first · highest interest), or "nhỏ nhất" (smallest) for Snowball.
- **Repayment:** "Ghi nhận đã trả" (record as paid) creates a transaction and updates the balance. Send a reminder 3 days before the due date.

### 6. Full overview and suggestions (module `insight`, screen S01)

- **S01 desktop:**
  - Hero with a 12-month total assets chart.
  - This month's income/expenses, the 6 jars, recent transactions.
  - Spending by category (segmented bar), suggestions, goals, upcoming payments.
  - Two cards in the same row have the same height.
  - A "Tùy chỉnh" (customize) button shows or hides each block.
- **S01 mobile:**
  - Balance, income/expenses, horizontally swipeable jars with page dots, one suggestion, today's transactions.
  - Everything else collapses into summary rows.
- **Rule-based suggestions**, showing only the most important one at a time. For example:
  - A category up ≥30% from the average of the last 3 months.
  - A jar almost used up.
  - A goal behind schedule.
  - A card payment due soon.
- **Charts** follow F06: fixed category colors, dark tooltip background, the key number before the graphic.

### 7. Notifications (module `notification`)

- In-app and email notifications; the user can turn each type on or off.

## Acceptance criteria

- **AC-1:** Unit tests for the pace formula in a calendar month, at its start, middle, and end, and in February (reworded for [ADR-105](../decisions/ADR-105-budget-calendar-month.md)).
- **AC-2:** Switching from 6 jars to 50/30/20 mid-month does not delete or change any transaction; amounts spent are recalculated under the new groups.
- **AC-3:** On the S06 sample data, the debt simulation gives Avalanche less total interest than Snowball and a debt-free date no later than Snowball's (unit test with fixed figures).
- **AC-4:** Running the recurring transaction job twice on the same day creates no duplicate transactions.
- **AC-5:** The emergency fund correctly computes months of runway from the average spending of 3 months (unit test).
- **AC-6:** Dropped by the user on 2026-12-25, as nothing closes any more ([ADR-105](../decisions/ADR-105-budget-calendar-month.md)).
- **AC-7:** S01, S04, S05, and S06 match the canvas artboards at 1440px and 390px.

## Out of scope

- Budgets shared by multiple members of a workspace.
- Investments and asset price tracking.
- AI cash flow forecasting.
