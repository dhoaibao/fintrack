# ADR-086: A new budget start day applies at once

- Status: Superseded by [ADR-105](ADR-105-budget-calendar-month.md): a budget has no start day.
- Date: 2026-12-10
- Supersedes: the start-day bullet under "Periods" in [ADR-032](ADR-032-budget-slice-1.md)

## Context

ADR-032 let a new start day apply from the next period only, through a bridging period. The open period kept its day, so S04 went on showing the old one after a save and nothing named the scheduled day. The owner reported this as being unable to set the start day again, and on 2026-12-10 decided that a new day applies at once and moves the open period with it.

## Decision

- **The open period becomes the new day's period that holds today.** On 2026-12-10, with 10/12–09/01 open on day 10, saving 25 opens 25/11–24/12, and every later period starts on day 25.
- **A closed period never changes.** When the new open start would fall on or before the end of a closed period, the open period keeps its start and ends where the new day's period holding today ends (10/12–24/12 in the example above).
- **The unclosed days before the new open start keep their day.** They run from the day after the newest closed period and are cut at the new open start, so 10/11–09/12 becomes 10/11–24/11. A period wholly inside the new open period disappears.
- **The plan's first period moves as a new setup would.** With nothing closed and no earlier period, the plan begins on the new open start and no ended period is created.
- **Nothing is scheduled any more.** A save removes every start day after the open period's start. Saving the day already in use moves no period.
- **The payday split does not run again.** If it ran for the open period, its marker moves to the new open start. The income, the limits, the transactions, the wallet balances, and the snapshots are not touched.
- **An ended period does not block this change.** It still blocks the other plan writes until it is closed, as ADR-032 says. This write is the only one that may redraw an unclosed period.
- **Who writes** is unchanged: only the owner.

No table or request shape changes. The rows of `budget_start_days` still give one schedule in which every day belongs to exactly one period.

## Consequences

- A period may be as short as one day or longer than a month. The limits and the income are not prorated, so its pace and its leftover follow the full amounts.
- A period that the change leaves ended must be closed before other plan writes. The planning run closes it after its day of grace (ADR-033), or the owner closes it by hand.
- Saving the earlier day again restores the earlier periods only while nothing between them has been closed.
- Spending moves between the open period and the one before it, so a jar may raise its over-plan alert once more, because the alert is keyed by the period's start.
- Recent-period averages, such as the emergency fund's, read the periods as they are now, a short or a long one included.
- A day that was scheduled under ADR-032 still takes effect on its date until the owner saves a start day again. No migration rewrites it.

## Alternatives

- **Keep the next-period rule and show the scheduled day:** no history moves, but the owner asked for the change to apply now.
- **Keep the open start and move only its end:** no ended period is ever created, but the open period would not begin on the new day.
