# ADR-032: Budget slice 1, limits without wallets

- Status: Accepted; [ADR-105](ADR-105-budget-calendar-month.md) replaces its periods, start day, close, typed income, and zero-based draft.
- Date: 2026-11-29
- Supersedes: the parts of the [Phase 3 spec](../specs/phase-3-financial-planning.md) that left these open; on 2026-11-29 the user settled them, and this ADR records how slice 1 builds them

## Context

Phase 3 starts with the first slice of the budget: screen S08 sets a workspace up, screen S04 runs the plan. The spec left four things open: whether a jar is a wallet, how a period boundary behaves and what closing one means, what happens to categories a method does not map, and where S08 opens. The canvas also differs from what the slice needs to draw, and it has no artboard for a period close.

## Decision

- **A jar and an envelope are limits, not wallets.** Splitting income into jars, and covering an envelope that is over plan, change the plan only. Money between wallets is recorded as a transfer with its own source only when it really moves and the user asks for it. No wallet is created per jar, and no transfer is written to represent a limit.
- **Periods.** `month_start_day` stays within 1–28, and a workspace keeps day 1 until its owner confirms the payday. A period ends the day before the next start day. Pace counts the elapsed days of the period including today, in the workspace timezone.
  - Superseded by [ADR-086](ADR-086-budget-start-day-applies-now.md): a new start day applies at once. Before it, the open period stayed as it was and a bridging period ran to the nearest new start day.
  - A period can be closed by hand once it has ended. Closing freezes a snapshot of that period's plan: its limits, its mapping, and its method. A transaction recorded later with an earlier date does not reopen it, change the snapshot, or write a transfer.
- **Methods and mapping.** Each method keeps its own category mapping, so switching methods in an open period regroups that period's spending and leaves other periods and the transactions untouched. The 6 jars and 50/30/20 start from a default mapping that S04 lets the owner edit; an envelope groups categories and takes a manual limit, as does zero-based. A category with no mapping is shown on a line of its own, never folded into "Khác" silently.
- **Superseded in part by [ADR-095](ADR-095-savings-jar-counts-transfers.md):** a jar counts the spending of its categories, and the savings jar also what the period moved into savings.
  - Zero-based may be saved as a draft with money still unassigned, and is only active once the unassigned amount is 0 ₫.
  - The amounts of a plan are whole đồng. Every split and rounding keeps the total equal to the income it came from.
- **Covering an over-plan envelope.** The only offer is a full cover from "Khác" in the same jar, and only when that envelope still holds enough after its own spending. The owner confirms it, and the two limits change together in one write. A partial cover, an insufficient source, and a stale request write nothing.
- **Who writes.** Only the owner of the workspace sets it up, changes the start day or the method, and confirms a cover. No member-invite or role flow is added.
- **What follows the canvas, and what does not.** S08 and S04 follow `S-Empty-{Desktop,Mobile}` and `S-Budget-{Desktop,Mobile}` for layout, tokens, typography, and the pace text, with these exceptions, which a canvas sync must keep:
  - The mobile S08 artboard draws the ratio bar but no income field; both layouts here accept a typed income, because the plan needs one.
  - The artboard describes an envelope by naming categories; here an envelope groups category groups, as the settled decision says.
  - The desktop S04 artboard also draws the automation block, which belongs to a later slice and is not shown.

## Consequences

- The transaction ledger stays the only record of money, so a budget change can never move a balance. Slice 1 adds a budget module, its own tables, and a snapshot, and no transfer.
- A closed period is a snapshot rather than a recomputation, so a late transaction leaves it alone; the open period keeps following the ledger.
- The slice needs its own migration. Later slices bring recurring transactions, the close job, goals, debts, and notifications; each may need its own ADR.

## Rejected

- **A wallet per jar:** it would show cash flow per jar, but it creates wallets and transactions that do not match real money, and a limit would start moving balances.
- **Budget in the browser only:** it would not survive a reload and would not be isolated per workspace.
- **Folding unmapped categories into "Khác":** it hides spending that the user has not classified, and S04 would report numbers the user cannot explain.

## Amendment: what slice 1 settled while it was built

These follow from the decision above and settle the cases it left open; the
round-1 review of the implementation named them.

- **One schedule, no day twice.** A period boundary comes from one schedule: the
  last confirmed start day that covers a day, or — before the first confirmation
  — the earliest confirmed day's own periods. Setup confirms the day that holds
  today, so no earlier period is left to overlap it.
- **A period that has ended is its own.** Once a period has rolled over, the plan
  may not change until that period is closed: a method, limit, share, mapping or
  cover write answers `409` and names the close. This is how the open period
  stays the only thing a change regroups, with no job and no history table.
- **A close is one read.** Closing reads the plan, the buckets, the mapping and
  the spending in one transaction under the workspace's budget lock, and freezes
  the period bounds, the method, the status (a zero-based draft stays a draft),
  the limits, the mapping, and the spending it counted. Reading the period again
  returns that image and nothing else.
- **A cover names its own source and period.** The request carries the "Khác" the
  owner confirmed, the open period the offer was shown in, the two limits they
  saw, and the amount. Another source, another period, a moved limit, or a source
  that no longer holds enough writes nothing.
- **Writes are serialized per workspace.** Every budget write takes an advisory
  lock on the workspace before it reads the plan, so two allocations cannot both
  see the same unassigned amount and both pass. A lost race on a unique index
  answers `409`, never `500`.
- **Totals are not a single entry.** A period's spending may exceed the cap of
  one entry, so a total travels as its own amount: the ledger sums it as a
  PostgreSQL `numeric`, and the wire codec reads that total up to 30 decimal
  digits. The jars are split from the income with integers only.
- **The shares of the six jars are written together.** They must add up to the
  whole income, which one share on its own can never do, so S04 edits them in one
  request and the server refuses any total but 100%.
- **The six jars and 50/30/20 give the whole income to their groups.** A new
  limit belongs to one of those groups (an envelope under a jar); only the
  envelopes and zero-based methods take limits at the top.
- **A plan has a revision.** Every write moves it and every view reports it. A
  cover names the revision and the period the owner saw, so a confirmation that
  is replayed — even after its two limits are put back — is refused instead of
  paying twice.
- **One lock per workspace, one snapshot per response.** The lock key is the
  canonical workspace id, so two spellings of it take the same lock, and the
  workspace day is read under that lock. A view is a single repeatable-read
  snapshot of the schedule, plan, buckets, mapping and spending, so one response
  can never mix two committed versions, and the totals it carries may exceed the
  cap of one entry, up to the 30-digit bound of the wire codec above.
- **A cover stays inside what can be stored.** The target may not be raised past
  the largest amount a limit can hold, and the source must be a real sibling
  under the same jar — two buckets at the top are not siblings.

## Amendment: what S04 and S08 do not follow, and why

These are the remaining differences from the canvas, approved on 2026-11-29
while the slice was reviewed, and the bound of a total.

- **The S04 summary leads with what is left.** A card on top of S04 states the
  income, what has been spent, what is left of the period and what that allows
  per remaining day, with the phone reading the remaining amount first as the
  artboards do. Order within one card is not the hierarchy the artboard draws;
  the numbers, the words and the per-day readout are.
- **A jar on a phone opens its detail under itself.** The artboard draws a
  separate detail screen with its own remaining-led summary and envelope
  section; here the tapped row expands the same bucket card the desktop shows,
  with the envelope rows, their pace, their cover offer and their limit editor
  inside it. The envelope section therefore lives in the card, not on a screen
  of its own.
- **The S08 preview tiles share one surface.** Each tile carries its bucket's
  colour marker and its share of the income on the same card surface, instead of
  the artboard's six differently tinted tiles. The numbers and the marks are the
  artboard's; the surface is not.

