# ADR-033: Recurring transactions and the period close job

- Status: Accepted; [ADR-105](ADR-105-budget-calendar-month.md) removes the period close job.
- Date: 2026-11-30
- Supersedes: parts of earlier ADRs. In [ADR-032](ADR-032-budget-slice-1.md), that only a person closes a period: a job now closes it too. In [ADR-013](ADR-013-workspace-isolation-rls.md), that the worker runs no business queries. In [ADR-002](ADR-002-money-and-tenancy.md), that every query is scoped by workspace, for the one query under [Workspace scoping](#workspace-scoping) only. The rest of all three stands.

## Context

Slice 2 of [Phase 3](../specs/phase-3-financial-planning.md) adds recurring transactions and closes budget periods without a person. Today the worker only starts pg-boss. A period closes only by hand, `closed_by` on its snapshot must name a user, and a transaction's `source` has no `recurring` value. The design canvas draws a "Định kỳ" (recurring) tag on transaction rows, but no screen that creates or manages a rule. This describes the repository when the decision was made; the [2a amendment](#amendment-what-2a-settled) records what has been built since.

On 2026-11-30 the user approved the jobs in scope, the three changes, the one day of grace, the library, the supported schedules, the behavior of rules, the 00:00 time, pausing an invalid rule, the query across workspaces, and the slice's acceptance criteria. The rest, such as how the job and a manual close work together, the database constraints, the reasons, and the rejected options, follows from those decisions, the current code, or the planning analysis. The user did not decide it item by item.

## Decision

### Scope and delivery

Slice 2 builds two jobs: creating due transactions and closing ended periods. It is delivered as three changes, each reviewed on its own:

- **2a:** the worker and the period close job.
- **2b:** recurring rules in the backend, their API, the creation job, the `recurring` source, and the "Định kỳ" tag.
- **2c:** the screen that manages rules.

None of the automation rules of Phase 3 requirement 2 is built, and the S04 automation block stays hidden:

- The payday split writes the plan, which stays frozen while an ended period is open.
- Moving the leftover to the savings jar does not fit [limits, not wallets](ADR-032-budget-slice-1.md) as it is written, and needs its own decision.
- The 85% alert belongs to slice 5.

Goal auto-contribution, debt reminders, jar alerts, and recurring transfers are also left to later slices.

### Closing a period

- A period gets one day of grace, in the workspace timezone. A period that ends on 30/11 can still take late entries during all of 01/12, and the job closes it from 02/12.
- The owner may still close by hand as soon as the period has ended.
- The job and the manual close share one routine, under the same workspace lock, so both freeze the same snapshot. The job skips a period that is already closed; a manual close of it still answers `409`.
- The job closes every period that is past its grace and still open, oldest first, each in its own transaction. It skips a workspace with no plan, and a period that ended before the plan began.
- `closed_by` becomes nullable. Null means the job closed the period.
- Plan writes keep answering `409` while an ended period is open, including during the grace.
- Within one run, a workspace's due transactions are created before its periods are closed.

### Recurring rules

- A rule is a template and an RRULE. It creates income or expense transactions only. Only the owner of the workspace writes rules, and a rule records who created it.
- Supported RRULE parts: `FREQ` of `DAILY`, `WEEKLY`, `MONTHLY`, or `YEARLY`; `INTERVAL`; an optional `UNTIL` date; and, for monthly rules only, `BYMONTHDAY`. Anything else is refused, `BYDAY` and `BYMONTH` included.
- A weekly rule repeats on the weekday of its start date, and a yearly rule on the day and month of its start date. More than one weekday takes more than one rule.
- A monthly rule must name its day: one `BYMONTHDAY` of 1 to 28, or -1 for the last day of the month. Its start date may be any day.
- A yearly rule that starts on 29 February is refused.
- These checks apply when a rule is created and when it is edited. They exist because RRULE skips a month or year that lacks the rule's day, also when that day comes from the start date. Local runs of the library showed this: a monthly rule on day 31 skips shorter months, and a yearly rule starting on 29 February fires in leap years only.
- `rrule-temporal` 2.3.0, which pg-boss already depends on, becomes a direct dependency of `apps/api`, pinned to that version.
- Dates are local dates in the workspace timezone. A created transaction has `occurred_at` at 00:00 local time on its due date, unlike a manual entry, which defaults to the current time.
- A rule starts today or later, so it never fills in the past.
- After the worker has been off, the next run creates every missed date up to today. One run has a limit; the next run creates the rest.
- A paused rule creates nothing. Resuming it skips the dates that passed while it was paused.
- Editing a rule affects only transactions that do not exist yet. A created transaction is an ordinary one that can be edited on its own.
- Deleting a rule is a soft delete. Its transactions stay, with source `recurring` and their link to the rule.
- A deleted recurring transaction is never created again.
- The template is validated like a manual entry. If its wallet or category stops being valid, the rule is paused and the failure is recorded, instead of being retried forever.

### One transaction per rule and date

- A transaction records its rule and its due date. The pair is unique within a workspace, deleted rows included.
- The database requires a rule on every `recurring` transaction, and on no other.
- Creating the transaction and moving the rule to its next date happen in one database transaction, so a repeated or concurrent run cannot create it twice.

### Workspace scoping

[ADR-034](ADR-034-recurring-rules-backend.md#finding-due-work) changes the number of these queries to one for each module. The jobs may run one query across workspaces to find due work. It selects only ids and the markers that say what is due. Every read and write after it is scoped by `workspace_id`. This is the one exception that this ADR makes to the rule that every business-data query is scoped by workspace. The rule is stated in [ADR-002](ADR-002-money-and-tenancy.md), in acceptance criterion AC-2 of the [architecture spec](../specs/architecture.md), and in the project rules in `AGENTS.md`. Workspace isolation between users, which that criterion tests, is unchanged.

### Management screen

2c is designed from the existing components, because the canvas has no artboard for it. Its own ADR records the design and must be accepted before 2c is built.

## Consequences

- The worker needs the database and the services that write transactions and close periods. If wiring them in also brings in the API's sign-in or request guards, the work stops and the user decides how to split the modules.
- RLS is still deferred ([ADR-013](ADR-013-workspace-isolation-rls.md)). When it is built, its policies must cover the new tables, and the query across workspaces needs access that does not open those tables to the API's login (inference).
- 2a needs a migration for `closed_by`. 2b needs one for the rules table, the transaction columns, and the `recurring` source.
- A user cannot create a rule in the app until 2c ships.
- A transaction created by catching up inside a period that is already closed does not change its snapshot, like any late entry.

## Open for 2b

[ADR-034](ADR-034-recurring-rules-backend.md) answers these questions.

- The limit of one catch-up run.
- Where the failure of a paused rule is recorded.
- If the limit of a catch-up run leaves dates uncreated inside a period that is due to close, closing it would freeze a snapshot without them. 2b must settle this before the creation job ships.

## Rejected

- **One pg-boss RRULE schedule per rule:** business data would sit in the pg-boss schema, without workspace scoping or a record of the dates already created.
- **A hand-written RRULE expander:** the project would own the date edge cases.
- **Moving days 29 to 31 to the last day of a shorter month:** logic outside RRULE that needs its own tests.
- **Closing at the first run after a period ends:** an entry made the next day for the last day would miss the snapshot.
- **A grace of three days:** plan changes would stay blocked longer.
- **Checking each workspace in turn instead of one query across them:** the number of queries in every run would grow with the number of workspaces.

## Amendment: what 2a settled

On 2026-11-30 the user approved the module wiring, the schedule, the failure handling, and how the criterion on real data is treated. The rest follows from those choices and the code.

- **Wiring.** The worker imports `BudgetModule` as it is. This answers the stop under [Consequences](#consequences): the import loads no sign-in module, registers no global guard, and needs no variable but `DATABASE_URL`. The controllers of the imported modules and `WorkspaceGuard` come along, and serve nothing without an HTTP server. A test starts the built worker with `DATABASE_URL` alone.
- **Schedule.** The worker runs the planning run every hour, in UTC, and once when it starts. It is one pg-boss queue, `planning-run`, which holds one queued or active run at a time. 2b adds the creation job to the same run, ahead of the close.
- **Failures.** A workspace that fails does not stop the others. Its periods close oldest first, so its later ones stay open. The log names the workspace and the error without its message. The run then ends as failed, with a count only, because pg-boss stores the error. It is not retried: the next scheduled run tries again.
- **Start-up.** The shutdown hooks are active once the worker has started. A signal that arrives earlier ends the process without them.
- **Criterion on real data.** S2-AC-6 is waived for 2a, not met. It stays open until a full period of the user's own data has closed.
