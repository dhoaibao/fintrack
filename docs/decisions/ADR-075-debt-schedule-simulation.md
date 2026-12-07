# ADR-075: The debt simulation reads the payment schedule

- Status: Accepted
- Date: 2026-12-07
- Supersedes: in [ADR-074](ADR-074-debt-payment-schedule.md), the decision "The simulation is unchanged" and its consequence that the simulation ignores the schedule; in [ADR-037](ADR-037-debts.md), the fixed budget of the simulation for a debt that has schedule rows. The rest of those ADRs stands.

## Context

The simulation of [ADR-037](ADR-037-debts.md) spends every month the starting minimums plus the extra amount, and a paid-off debt's minimum rolls on to the next. ADR-074 left it as it was. For a debt like the user's SPayLater account (owed 1.158.619 ₫, bills of 941.700, 100.000, and 116.919 ₫ on 10/01, 10/02, and 10/03/2027) its figures depend on the minimum that was typed: 941.700 gives 2027-02, 386.000 gives 2027-04, and the bills end in 2027-03.

On 2026-12-07 the user chose the decisions below from a plan that compared four paths. The [spec](../specs/debt-schedule-simulation.md) holds the requirements and acceptance criteria.

## Decision

- **Rows are paid in their month.** A scheduled debt pays each simulated month the sum of what is left on the rows due in that month, never more than clears it, and 0 in a month with no row. A row due in the month of today or before it is paid in the first simulated month, so month 0 stays today's snapshot.
- **Rows sit beside the budget.** While a row remains, the debt's minimum is not in the budget and it takes none of the extra. The month after its last row, a debt that still owes joins the others: its minimum enters the budget and it takes extra in the order of the strategy. A debt that its rows cleared adds nothing, so a finished schedule frees no money.
- **Interest is not changed.** A debt with a rate accrues interest in a month in which it pays nothing.
- **One input for the API and the web.** `simulatedDebtOf` in `packages/shared` builds the input from a debt, and both the debts view and the plan dialog call it.
- **The minimum total** counts a debt's next row, capped at what is owed, as its due card does. A debt without a next row counts its minimum as before.
- **No migration, no new query, no word on a screen.**

## Consequences

- The debt-free month of a plan with a scheduled debt can be later than before, because the schedule frees no money. With a 28% card and the SPayLater rows, an extra of 500.000 ₫ gives 2027-07, where the old simulation gave 2027-04 by paying 941.700 ₫ a month and rolling it on.
- Debts without rows, and debts whose rows are covered, give exactly the figures that they gave.
- The independent review of the run is required: the figures of the debts view are consumed by the web and are computed by one calculation shared by the API and the web.

## Rejected

- **An average minimum taken from the schedule:** wrong month by month; for the SPayLater rows three payments of 386.000 ₫ end in 2027-04, not 2027-03.
- **Telling the owner to type a better minimum:** it goes stale after each payment.
- **The extra amount paying rows early:** whether a lender accepts early payment is not known, and the extra would hide the due dates the owner entered.
- **Keeping a scheduled debt's minimum in the budget all along:** it overstates what is paid and is what the old simulation did.
- **Paying overdue rows in the current month:** it would change the first point of the projection, which is today's owed.
