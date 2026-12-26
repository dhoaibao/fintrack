# ADR-034: Recurring rules in the backend

- Status: Accepted; [ADR-105](ADR-105-budget-calendar-month.md) removes the close that waited for owed dates.
- Date: 2026-11-30
- Supersedes: parts of earlier decisions. In [ADR-033](ADR-033-recurring-and-period-job.md#workspace-scoping), that the jobs run one query across workspaces: they run one for each module that has due work. In the data table of the [architecture spec](../specs/architecture.md#data), that a rule's template is one JSON column. The rest of both stands.

## Context

Slice 2b of [Phase 3](../specs/phase-3-financial-planning.md) builds the recurring rules, their API, and the job that creates their transactions. [ADR-033](ADR-033-recurring-and-period-job.md) set their behavior and left questions open for 2b. Two of its choices did not hold: rules and budget plans belong to different modules, and a module never reads another module's tables, so no one query can find both kinds of due work; and a JSON template would leave the database unable to check a rule's money or references.

On 2026-11-30 the user approved: the limit of a catch-up run, how the close job waits, where a pause is recorded, the log line for a skipped start-up run, one id-only query for each module, typed template columns without a split, how a schedule is edited, who reads and who writes, the bound of `INTERVAL`, the form of `UNTIL`, that resuming checks the template again, that a second delete answers `404`, that the timezone needs a note only, and that the web adds the tag only. The rest, such as the routes, the answers to a repeated pause or resume, and a rule with no date left, follows from those choices and the code. The user did not decide it item by item.

## Decision

### The stored rule

- `recurring_rules` has typed columns for the template: kind (income or expense), amount, wallet, category, title, and note. The amount is a positive `bigint` with the same cap as a transaction's, and composite foreign keys keep the wallet and the category in the rule's workspace.
- A template has no split. A recurring transaction counts with its whole amount.
- The rule is stored in one spelling of its RRULE. `starts_on`, `next_run_on`, and a transaction's `recurring_on` are local calendar days. `next_run_on` is the earliest date still owed, or null when no date is left; only the server writes it.

### Schedules

- `INTERVAL` is 1 to 365.
- `UNTIL` is a date written as `YYYYMMDD`, and that day counts. A date-time form is refused, and so is an `UNTIL` before the start date.
- A schedule that has no date between its start and its `UNTIL` is accepted, and the rule reads as ended.
- The dates are expanded in a UTC calendar with every day at midnight, so no timezone moves one. A transaction is at 00:00 of its date in the workspace timezone at the time it is created.
- The workspace timezone cannot be changed today. If that is built, the dates of a rule stay as they are, and only the time of later transactions follows the new zone.

### API

- Routes under `/api/workspaces/:workspaceId/recurring-rules`: `GET`, `POST`, `PATCH /:ruleId`, `POST /:ruleId/pause`, `POST /:ruleId/resume`, and `DELETE /:ruleId`.
- Members read. Only the owner writes, and anyone else gets `403`. A rule that is deleted, unknown, or of another workspace is `404`, so a second delete is too.
- A rule is read with its `status` (`active`, `paused`, or `ended`), `pausedAt`, and `pauseReason`. The reason is a code, never a message.
- A transaction carries `source` `recurring`. It does not carry its rule or due date.

### Changing a rule

- `PATCH` changes only the fields sent. A changed template is checked as a manual entry is, and affects only transactions that do not exist yet.
- A change of `rrule` or `startsOn` must send a `startsOn` of today or later, and the dates are counted anew from it. **Dates that the old schedule still owed are dropped.** Sending the stored values again changes nothing.
- Resuming checks the template again and moves to the first date of today or later. Pausing a paused rule keeps its reason, and resuming a running rule changes nothing, so neither can drop an owed date by accident.

### Creating transactions

- One run creates at most 100 dates for each rule; the next run goes on.
- Each date is one database transaction: it locks the rule's row, checks the template, writes the transaction, and moves the rule. A date that already has a row, deleted or not, is passed over.
- A template that fails the reference check pauses its rule with `wallet_invalid` or `category_invalid`. A pause by the owner is `owner`. No route can make a wallet invalid today, because a foreign key keeps it in place.
- Any other error leaves the rule where it was, to be tried by the next run. The other rules and workspaces go on, and the run ends as failed. The log names the workspace and the rule, never a message or an amount.

### Closing waits for owed dates

- The close job leaves a period open while a running rule still owes a date on or before the period's end. This covers a catch-up that is not finished and a rule or workspace that failed.
- A paused rule owes nothing, because resuming it skips the dates that passed.
- The close by hand does not wait. It freezes what the owner sees, and a date created later is a late entry.

### Finding due work

Each of the two modules runs one query across workspaces: the budget finds the workspaces with a plan, and the transaction module finds those with a running rule that owes a date no later than the day after the UTC day. Both select workspace ids only. Every later read and write is scoped by `workspace_id`. These two queries are the only exceptions to that rule. This changes nothing about isolation between users.

### The start-up run

The queue holds one queued or active run. After a hard crash, an orphaned active run can block the start-up run until pg-boss expires it; the installed pg-boss 12.39.0 source sets 15 minutes by default (not reproduced). The queue stays as it is, and the worker logs when the start-up run is skipped. A later hourly run does the work.

## Consequences

- A rule that keeps failing keeps its workspace's periods open, so plan changes keep answering `409` ([ADR-032](ADR-032-budget-slice-1.md)). The log names the rule in every run. The owner can close by hand, pause the rule, or delete it.
- Until 2c, a rule is created and changed through the API only.
- RLS is still deferred ([ADR-013](ADR-013-workspace-isolation-rls.md)). Its policies must cover `recurring_rules`, and both due-work queries need access that does not open those tables to the API's login (inference).

## Rejected

- **One query that joins rules and plans:** it breaks the rule that a module reads only its own tables.
- **A JSON template:** the amount would be a string, with no money check and no foreign keys.
- **A close by hand that waits too:** it needs a new message in the web app, and would block the owner while the worker is down.
- **A limit for a whole run across workspaces:** one workspace could delay the others.
- **A table of pause failures:** nothing needs the history.
- **Cancelling orphaned jobs at start-up:** it could cancel a run that is alive.
