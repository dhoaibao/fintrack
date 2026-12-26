# ADR-105: The budget counts a calendar month

- Status: Accepted
- Date: 2026-12-26
- Supersedes:
  - [ADR-032](ADR-032-budget-slice-1.md): periods, start day, close, and the typed income; that zero-based is a draft and refuses limits above the income
  - [ADR-033](ADR-033-recurring-and-period-job.md) and [ADR-034](ADR-034-recurring-rules-backend.md): the period close job, and that a close waits for the dates a rule owes
  - [ADR-036](ADR-036-goals-and-funds.md), [ADR-039](ADR-039-overview.md), and [ADR-069](ADR-069-redesign-overview-changes.md): averages, trend, and titles by budget period, and the place of the close in the planning run
  - [ADR-038](ADR-038-notifications.md): that a jar alerts only in an active plan, and after the close
  - [ADR-040](ADR-040-budget-automation-rules.md): the payday split and the leftover move
  - [ADR-051](ADR-051-redesign-budget.md): the hidden month stepper, the mapping dialog, the unmapped card, and the period settings
  - [ADR-086](ADR-086-budget-start-day-applies-now.md): all of it
  - [ADR-095](ADR-095-savings-jar-counts-transfers.md): the frozen set-aside of a closed period, and the leftover offer

## Context

The user found the budget hard to use and of little value, and its setup the worst part: a start day to confirm, an ended period to close before anything could change, an income typed by hand that no transaction moved, and categories assigned in a dialog away from the spending that waited for them. They asked to keep the four methods and drop the rest. The [spec](../specs/budget-calendar-month.md) holds the decisions they made and the acceptance criteria.

## Decision

- **Month.** A budget is one calendar month in the workspace's timezone, read as `?month=YYYY-MM`, by default the current one. It is always counted live from the transactions. Nothing opens, closes, or freezes. A month that has not begun answers 400.
- **Income.** It is the sum of the month's income transactions that the owner left ticked. Every one is ticked until it is unticked. While a month has none, the ticked total of the month before stands in, marked provisional, and no month further back does.
- **Unticked only.** `budget_income_exclusions` holds a row for each unticked transaction and nothing for a ticked one, so a later income needs no write. The row stays through a delete, a restore, and a move. The budget reads the incomes through `TransactionService`; only the foreign key names their table.
- **One plan for every month.** The method, shares, limits, and categories have no history: an earlier month is recomputed with those of today, and says so. Its income ticks are its own.
- **No draft.** Zero-based shows what is left to place, or below zero what it placed beyond the income, and refuses neither. A stored draft becomes active at its next write.
- **Totals.** The income is a sum, so it, the limit of a jar that takes a share of it, and what is unassigned travel as totals and may pass the cap of one amount.
- **Writes.** `PUT budget/income/:transactionId` ticks or unticks, also before there is a plan, and only the owner may. It and the category write take the month on the screen and answer with it. The web reads the other months again after any write.
- **Planning run.** It creates due transactions, makes goal contributions, and notifies. It no longer closes or splits. The alert of a jar over 85% stays, once for each jar and month, on a provisional income too.
- **Migration.** It only adds the new table. The period tables, the unused columns of the plan, the closed snapshots, and their Drizzle definitions stay, so that the image before this one can run on the same database. A new plan stores an income of 0.

### Chosen while building

- The month before is the only fallback, also for an earlier month on the screen.
- An income without a title is named by its category.
- A member sees the ticks and the category fields, switched off.
- An earlier month names a jar "Trong kế hoạch" or "Vượt kế hoạch", as it has no pace.
- A jar that takes a share of no income is neutral and says "Chưa có hạn mức", also on the overview.
- An alert stored before this decision keeps its two dates when they are no calendar month.

### Rejected

- **A row for each ticked income:** every new income would need a write, or would not count.
- **Limits or categories kept for each month:** more to store and explain than the user asked for.
- **Dropping the old tables now:** the previous image could not run after a rollback.

## Consequences

- A small early income, such as interest on day 2, replaces the provisional figure: the jars shrink, and a jar's only alert of the month may fire. Unticking that income puts the figures right.
- Changing the method, a limit, a share, or a category also changes what earlier months show.
- Zero-based plans with money still to place now raise the 85% alert.
- An alert is keyed by the first day it covers. A workspace whose start day was not 1 may get one more alert for each jar in the month this is deployed.
- After a rollback, the previous image shows the last typed income, or 0 for a plan made later, and closes the months that ended meanwhile.
- A tab that was open before the deploy has to be loaded again.
- `month_start_day` stays in the workspace and its response, unused.
- The old tables and columns wait for a cleanup of their own, once no rollback needs them.
