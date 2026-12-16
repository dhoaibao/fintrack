# ADR-098: A Trả sau schedule save moves what is owed

- Status: Accepted
- Date: 2026-12-16
- Supersedes: in [ADR-074](ADR-074-debt-payment-schedule.md), for the kind `pay_later` only, the rule that a schedule save leaves what is owed alone (Owed stays derived). The rest of ADR-074 stands.

## Context

ADR-074 keeps what a debt owes and its payment schedule apart: a save replaces the rows and never writes `owed_base`. On a Trả sau the owner reads the rows as the debt itself. When a bill turned out larger and they raised its row, the debt's total stayed at the old figure, and a payment of the new amount could be refused as more than is owed. On 2026-12-16 the owner reported this and chose the rule below over keeping the two apart, over setting owed to the sum of the rows, and over asking on each save.

## Decision

- **The difference moves what is owed.** On a save of a `pay_later` schedule, under the lock on the debt, owed becomes owed before plus the sum of the new amounts less the sum of what was left on the rows as a read showed them. It is restated in `owed_base` as an edit of the owed amount is, and no transaction is created, so balances, spending, and the budget do not move.
- **Zero first.** A difference that would take owed below 0 gives 0, and `owed_base` is worked out from that, so that no credit is left to swallow later spending.
- **Nothing left before, nothing moves.** With no rows, every row covered, or nothing owed, the new rows split what is already owed, and owed stays. _Superseded in part by [ADR-099](ADR-099-pay-later-owed-from-schedule.md): with nothing owed, the sum of the new rows becomes what is owed._
- **Clearing is not paying.** An empty list stops tracking the rows and leaves owed.
- **A stale editor is refused.** The write takes an optional `seenLeft`, the sum of what was left when the editor opened. A Trả sau save whose `seenLeft` is not that sum now answers `409` on the path `schedule` and stores nothing: without it, a payment made after the editor opened would be added back. A client that sends none is not checked.
- **Cards and loans keep ADR-074.** A card's schedule is often one part of a statement, and a loan's may hold interest.

## Consequences

- Removing all rows but one lowers owed by the removed rows, while removing all of them does not.
- A row whose date has passed blocks the save until it is deleted, which lowers owed by what was left on it, or given a new date, which does not.
- A purchase recorded by hand as an expense on the wallet and then added as a row is counted twice. "Mua trả sau" records both at once.
- A restated `owed_base` also moves the past months of the owed history, as an edit of the owed amount does.

## Rejected

- **Owed equal to the sum of the rows:** spending on the wallet that is not in the schedule would disappear from the debt.
- **A choice on each save:** one more control for a question that has the same answer almost every time.
- **An expense or a balance adjustment for the difference:** the change corrects a figure and is not new spending.
- **Adding the difference to `owed_base` without applying zero:** a large removal would leave a negative owed that hides later purchases.
