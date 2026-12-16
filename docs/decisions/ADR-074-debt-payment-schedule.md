# ADR-074: A payment schedule for debts

- Status: Accepted
- Date: 2026-12-07
- Supersedes: in [ADR-037](ADR-037-debts.md), the rule of the next due date and of a cycle's payment (Due dates), the words of the due card and of the priority reason (The screens, 4b), the default of a payment (The owner's actions, 4c), and the query of due debts (API). In [ADR-038](ADR-038-notifications.md), the due date and amount that a debt reminder reads. In [ADR-053](ADR-053-redesign-debts.md), the content of the debt's page. The rest of those ADRs stands.

## Context

A debt has one `due_day` and one `min_payment`. The next due date is the first date from today with that day, and a card's reminder asks for everything it owes. That fits a bank card. It does not fit a buy-now-pay-later account whose bills differ in amount and skip months. The user's SPayLater debt owes 1.158.619 ₫ in three bills of 2027, and the app says it is due on 10/12 and would send a reminder for it.

On 2026-12-07 the user chose the decisions below from a plan that compared four paths. The [spec](../specs/debt-payment-schedule.md) holds the requirements and acceptance criteria.

## Decision

- **A schedule table.** `debt_schedule_entries` holds `workspace_id`, `debt_id`, `due_on`, and `amount` (above 0, within the cap). A unique index on `(workspace_id, debt_id, due_on)` and a composite foreign key to `debts(workspace_id, id)`, as `debt_payments` has. A debt with no rows behaves as before. It works for every kind.
- **Owed stays derived.** Progress through the schedule is the payments counted now less one figure, `debts.schedule_paid_base`, kept when the schedule is saved. Payments cover rows from the oldest. The figure is not a balance: owed is still `owed_base` less the ledger. _Superseded in part by [ADR-098](ADR-098-pay-later-schedule-moves-owed.md): a save of a Trả sau's schedule restates `owed_base`._
- **The schedule drives the due card and the reminder** while a row has something left. When none has, the day-of-month rule of ADR-037 applies, so a later real bill still has a due date. The reminder key and the notification table do not change.
- **One write, the whole list.** `PUT /debts/:debtId/schedule`, owner only, under the lock on the debt, up to 24 rows, dates on or after today. It sets the paid base.
- **The simulation is unchanged** in this slice. _Superseded by [ADR-075](ADR-075-debt-schedule-simulation.md): the simulation reads the schedule._
- **The priority line** leaves out "Lãi cao nhất." for a debt with 0% interest ranked first by Avalanche.

## Consequences

- A debt's page has a schedule list and an editor. `docs/DESIGN.md` gains their pattern before they are built.
- A payment recorded before the schedule was saved, and then edited or deleted, shifts the schedule. A card charge made later does not.
- The simulation ignores the schedule, so its debt-free month for a debt like SPayLater is an estimate. _Superseded by ADR-075._
- The migration is the next one after 0021.
- The independent review of the run is required: a migration, a new endpoint, and a changed reminder rule.

## Rejected

- **A provider-specific kind (SPayLater):** its rules are a vendor's and change.
- **Extending the installment kind:** a card-like account's purchases are already expenses on its wallet, and an installment's payments are expenses too, so spending would be counted twice. It also keeps one due day and one minimum, and its kind cannot change.
- **Only new words and a quieter reminder:** nothing stored says that no bill is due on 10/12.
- **One "next payment" override on the debt:** the owner re-enters it after every payment, and when it lapses the day-of-month fallback can claim a date and amount nobody knows.
- **Deriving progress from owed alone, or counting payments from the day of saving:** a later card charge would count against the earliest row, or a payment made earlier on the same day would count wrongly.
- **The schedule inside the simulation:** it changes the fixed budget of ADR-037's simulation; left for a later slice.
