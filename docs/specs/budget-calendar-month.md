# Budget by calendar month

- Status: draft
- Backlog item, written on 2026-12-25 against `6616e22`. Nothing here is built. The user settled the decisions below and asked to keep the plan for later. Before work starts, check the paths against the code and have the user approve the criteria.
- Changes: the period, closing, automation, and start-day parts of [ADR-032](../decisions/ADR-032-budget-slice-1.md), [ADR-033](../decisions/ADR-033-recurring-and-period-job.md), [ADR-040](../decisions/ADR-040-budget-automation-rules.md), and [ADR-086](../decisions/ADR-086-budget-start-day-applies-now.md), and the leftover and freezing parts of [ADR-095](../decisions/ADR-095-savings-jar-counts-transfers.md). The work records a new ADR for this.

## Goal

The user finds the budget hard to use and of little value, and the setup is the worst part. In the user's words:

> van giu cac phuong nhu hien tai, nhung khong config ky nua, no gay rac roi ve mac tinh toan. o nhap thu nhap, neu se get cac giao dich thu trong thang cua toi de toi select. sau do chia tien theo quy tac duoc chon de toi xem. va 1 noi de toi gan danh muc vao cac lo do la duoc. cu tinh trong thang, khong can dau ky, cuoi ky, hay chot gi ca

That is: keep the four methods, drop every period setting, pick the income from the month's income transactions, split it by the chosen method, and give one place to assign categories to jars. Everything counts by calendar month, with nothing to open or close.

## Problems today

- A plan has a start day, and an ended period must be closed before the plan can change.
- The income is typed by hand, and new income transactions do not change it.
- Categories are assigned in a settings dialog, while unassigned spending stands in another card.
- Envelopes and zero-based start empty, and zero-based refuses limits above the income.
- The page has no way to another month, though the API can read one.

## Decisions of the user

1. Every income transaction of the month is ticked by default, later ones included. The user unticks those not to split, such as a refund.
2. A month with no ticked income uses the previous month's ticked total, marked provisional ("tạm tính"), until its first ticked income.
3. The payday split and the leftover move are removed. The alert of a jar over 85% stays.
4. Earlier months can be viewed with a month picker. Their figures are recomputed with today's method and categories.
5. The calculation and the screens are built in one run.
6. The 10 files under [Files to delete](#files-to-delete) may be deleted. Any other deletion needs a new yes.
7. The result may be committed to `main` after review and checks. It is never pushed without a new request.
8. AC-6 of the [phase 3 spec](phase-3-financial-planning.md) is dropped. The user accepts phase 3 after trying the new budget.

## Requirements

### 1. Month and income

- The budget counts one calendar month in the workspace timezone. No start day, close, or frozen figures.
- The income is the sum of the month's ticked income transactions. With none in this month or the one before, it is 0.
- Limits set by hand stand every month. The method, shares, limits, and categories can change at any time, and apply to every month shown.
- Zero-based has no draft state. It shows what is unassigned, or assigned beyond the income, and refuses neither.
- The pace formula, the cover from "Khác", and the set-aside count are unchanged. A leftover transfer recorded earlier is still left out of the set-aside.

### 2. Screens

- **Setup** is one screen: the income list, the method, and the split. Starting sends the method alone.
- **Page order:** summary, jars, the income card beside the category card, then settings with add a limit, the six shares, and the alert link.
- **Income card,** used in setup and in the plan: a tick, title, day, and amount for each income, under the ticked total. A tick saves at once. A member only reads it. An empty month offers to add a transaction.
- **Category card,** the only place to assign categories: unassigned ones first on a warning tint, with their count and spending. A category goes to a jar, an envelope inside a jar, or a top-level envelope. The mapping dialog and the unmapped card go. A line under the summary leads to the card when unassigned categories have spending.
- **Month picker** in the header, the existing `MonthPicker`, up to the current month. An earlier month says that it is recomputed. It shows no pace, per-day figure, cover, limit editor, or settings, and its method switch is off. Income ticks there count for that month; categories count for every month.
- **Wording:** the overview, notifications, alert emails, and the emergency fund say month, in Vietnamese and English. The overview marks a provisional income. A stored alert whose dates are no calendar month keeps its dates.

### 3. Data and API

- A new table `budget_income_exclusions (workspace_id, transaction_id)` in the budget module holds only the unticked transactions, with a composite foreign key to `transactions`. An unticked transaction stays so after a restore or a move.
- The migration only adds that table. The old period tables, columns, and closed snapshots stay unused, so that the previous image can still run. Their Drizzle definitions stay too, or `db:generate` would write drops.
- The budget module reads the income through a new `TransactionService` method, and ticks through `PUT budget/income/:transactionId`.
- `monthStartDay` stays in the workspace response, unused.
- The planning run keeps the recurring transactions, contributions, and notifications, and loses the close and the split.

### Examples

| Case | Result |
| --- | --- |
| 50/30/20, a salary of 30,000,000 and a refund of 2,000,000 | Income 32,000,000; limits 16,000,000 / 9,600,000 / 6,400,000 |
| The owner unticks the refund | Income 30,000,000; limits 15,000,000 / 9,000,000 / 6,000,000 |
| 1 January without income, after a December of 30,000,000 | 30,000,000, "Tạm tính theo tháng 12", until the first ticked January income |
| "Mua sắm" is unassigned with 1,600,000 spent, and goes to "Hưởng thụ" | It leaves "Chưa xếp", and that jar's spending rises by 1,600,000 |

## Effects to know

- A small early income, such as 50,000 of interest on day 2, replaces the provisional figure. The jars shrink, and a jar's only 85% alert of the month may fire. Unticking that income corrects the figures.
- Changing the method, limits, shares, or categories also changes what earlier months show.
- Zero-based plans with unassigned money start to raise the 85% alert.
- After a rollback, the previous image shows the last typed income (0 for plans made later) and closes the months that ended meanwhile.
- Tabs left open from before the deploy need a reload.

## Acceptance criteria

- **AC-1:** For any day, also with an old start day of 25 and closed snapshots, the budget covers that day's calendar month and reads live from the transactions. The overview trend counts the same months. A later month answers 400.
- **AC-2:** When an income is added, unticked, ticked, deleted, restored, or moved, the income is the exact sum of the month's live ticked ones, and ratio limits add up to it.
- **AC-3:** Without ticked income, the budget uses the previous month's ticked total as provisional, or 0; the first ticked income of the month replaces it.
- **AC-4:** A tick by a member, for another workspace, or for an id that is no live income answers 403 or 404 and writes nothing. The owner can tick before setup.
- **AC-5:** In a new month every plan change succeeds with nothing to close, and zero-based accepts limits above the income.
- **AC-6:** The planning run creates recurring transactions and contributions, alerts once per jar and month, and writes no snapshot and no plan. The start-day, close, automation, and leftover routes answer 404.
- **AC-7:** The migration only creates the new table, every older table and column stands, and a row for another workspace's transaction is refused.
- **AC-8:** The set-aside counts as in ADR-095, without the leftover transfers recorded earlier.
- **AC-9:** Setup shows the income list, the four methods, and the split on one screen, and also starts with no income.
- **AC-10:** The income list saves a tick at once, says a failure in the card, is read-only for a member, and names provisional and empty months.
- **AC-11:** For each method, and with envelopes inside jars, one card holds every expense category, unassigned first, and no other place assigns them.
- **AC-12:** An earlier month shows its own figures and income without pace or plan editing. Ticks and categories still save there and keep the month.
- **AC-13:** The budget page offers no start day, close, typed income, split, or leftover, in both languages. A ratio jar without income says that it has no limit yet.
- **AC-14:** The overview, notifications, emails, and the emergency fund say month in both languages.
- **AC-15:** At 1440x900 and 390x844, in both languages, the income, split, and jars read at a glance, touch targets on the phone are at least 44px, and nothing scrolls sideways.
- **AC-16:** At both sizes, an earlier month opens from the picker, and coming back restores the pace and the editing controls.
- **AC-17:** The new ADR, S04 and S08 of `docs/DESIGN.md`, and the phase 3 spec describe the result, and phase 3 is not marked accepted.

Evidence: AC-1 to AC-8 by the integration tests, AC-9 to AC-14 by `bun run test`, AC-15 and AC-16 by `bun run test:e2e` and a browser pass, AC-17 by reading. The commands are in [`AGENTS.md`](../../AGENTS.md#verification).

## Plan

The new tests of AC-1 to AC-7 and AC-9 to AC-14 fail first.

1. Write the failing API tests (`apps/api/test/integration/`). Test the new table with raw SQL, as importing a missing table would fail the whole file.
2. Write the failing web tests through the page (`apps/web/src/{budget,overview,notifications,goals}`), and the one of the alert email.
3. Change the shared contract (`packages/shared/src/schemas/budget.ts`, `budget.ts`, `notification.ts`).
4. Add the table and generate its migration. Stop if it drops or alters anything old.
5. Rebuild the budget module on months (`apps/api/src/budget/`, `transaction.service.ts`, `workspace-access.service.ts`).
6. Take the close and the split out of `apps/api/src/worker/planning-run.service.ts`, and port the other integration tests.
7. Rewrite S04 and the budget setup of S08 in `docs/DESIGN.md`, with existing tokens and components only.
8. Move the web data to the new contract, and remove the automation block and the leftover sheet.
9. Build the income card, and use it in setup and in the plan.
10. Build the category card, and remove the mapping dialog and the unmapped card.
11. Add the month picker and the view of an earlier month.
12. Change the wording on the overview, in notifications, emails, and the emergency fund.
13. Rewrite the browser tests (`budget`, `getting-started`, `goals-view`, `notifications`, `english`, `overview`), and drop the `budget-start-day` test route.
14. Record the ADR, and update the phase 3 spec, the architecture, the runbook, and `AGENTS.md`.

The work needs an independent review: it changes the database, the API contract, and financial figures.

### Files to delete

They serve only closing, the start day, the payday split, or the leftover.

- `apps/api/src/budget/`: `budget-automation.ts`, `budget-automation.spec.ts`, `due-periods.spec.ts`, `start-day-change.spec.ts`
- `apps/api/test/integration/`: `budget-automation.int-spec.ts`, and `budget-close-job.int-spec.ts` once its failing-workspace and built-worker cases have moved
- `apps/web/src/budget/`: `automation-block.tsx`, `automation-block.spec.tsx`, `automation.ts`, `leftover-sheet.tsx`

## Out of scope

- A safe-to-spend figure, limits per category, and the remaining limit in the add-transaction form.
- Limits, shares, or categories kept per month, and inheriting a parent category's jar.
- Dropping the old tables and columns, or removing `monthStartDay` from the workspace response.
- Making the pace fair to a fixed bill paid on day 1: it shows as ahead of pace today, and still will.
- Renaming or deleting an envelope on the screen, which only the API can do today.
