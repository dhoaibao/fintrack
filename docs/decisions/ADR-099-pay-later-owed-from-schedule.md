# ADR-099: A Trả sau that owes nothing takes its schedule as what is owed

- Status: Accepted
- Date: 2026-12-16
- Supersedes: in [ADR-098](ADR-098-pay-later-schedule-moves-owed.md), for a debt that owes nothing, the rule that a save with nothing left on the rows leaves owed alone (Nothing left before, nothing moves). The rest of ADR-098 stands.

## Context

A new Trả sau asked for what it owed, and then for the schedule that adds up to the same figure. The owner had to sum their bills first. Leaving the figure at 0 did not help: at 0 every row reads as nothing left, so ADR-098 never raised owed, and the editor was not offered. On 2026-12-16 the owner asked for the figure to be optional and for the schedule to add it up.

## Decision

- **Owed is optional on a new Trả sau.** The create form sends 0 for an empty field. The API still requires the field. Other kinds, and every edit form, still require a figure, so that emptying a stored one does not zero a debt.
- **At zero, the rows are what is owed.** A save with rows on a `pay_later` that owes 0 sets owed to the sum of those rows, whether the debt is new or was paid off. No transaction is created. With something owed, ADR-098 decides as before.
- **A credit is not applied.** On a wallet paid past zero, owed still becomes exactly the sum of the rows, as ADR-098's "Zero first" has it.
- **The editor stays in reach.** "Sửa lịch" is offered on a Trả sau that owes nothing. Cards and loans at 0 still hide it.
- **An archived wallet takes no new debt.** A save that would raise owed while the wallet is archived answers `409` on the path `card`, as a purchase does. Clearing the schedule still succeeds.
- **A save that crossed zero is refused.** At zero nothing is left on the rows, so `seenLeft` cannot tell a payment that cleared the debt after the editor opened. The write takes an optional `seenOwed`; a Trả sau save is refused with `409` on the path `schedule` when it differs from owed now and one of the two is 0. A change that does not cross zero is accepted, as ADR-098 accepts it.
- **One balance read.** The save reads the wallet balance once and uses it both for owed and for the new `owed_base`, so that an expense committed during the save is not cancelled out.

## Consequences

- After the last bill is paid, rows saved for the same bills again make them owed again.
- Expenses on the wallet of a Trả sau that owed 0 make it owe something, and rows saved after that split that figure instead of adding to it.

## Rejected

- **`owed` optional in the API:** a contract change that the form does not need.
- **Refusing every save whose `seenOwed` differs:** an expense on the wallet after the editor opened would refuse a save that ADR-098 takes.
- **Taking a credit off the new rows:** the owner would enter 500.000 and see 300.000 owed, with nothing on the screen to explain it.
