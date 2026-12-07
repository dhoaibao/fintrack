# Debt schedule in the simulation

Status: implemented

## Goal

Let the Avalanche and Snowball simulation read the payment schedule of a debt ([ADR-074](../decisions/ADR-074-debt-payment-schedule.md)), so that the debt-free month, the interest, the projection, and the monthly minimum total follow the bills that the owner entered. [ADR-074](../decisions/ADR-074-debt-payment-schedule.md) left the simulation unchanged; that left the user's Shopee SPayLater debt (owed 1.158.619 ₫, bills of 941.700, 100.000, and 116.919 ₫ on 10/01, 10/02, and 10/03/2027) with a debt-free month that depends on whatever minimum was typed. See [ADR-075](../decisions/ADR-075-debt-schedule-simulation.md).

## Requirements

- **A scheduled debt pays its rows.** A debt with rows that have something left pays, in each simulated month, the sum of what is left on its rows due in that month, never more than clears it, and 0 in a month with no row. Interest rules do not change: in a month with no payment a debt with a rate still accrues interest.
- **Month of a row.** A row belongs to the calendar month of its due date. A row due in the month of today, or before it, is paid in the first simulated month, so the first point of the projection stays today's owed.
- **Outside the budget.** While a row remains, the debt's minimum is not in the monthly budget and the debt takes none of the extra amount. The rows are paid beside the budget.
- **After the last row.** In the month after its last row, a debt that still owes joins the others: its minimum enters the budget from then on and it takes extra in the order of the strategy. A debt that its rows cleared never enters the budget, so a finished schedule frees nothing.
- **Debts without rows** are simulated exactly as before, the S06 sample included.
- **One input.** The API and the plan dialog build the input of the simulation from a debt with one shared function, so that they cannot give different figures.
- **The minimum total.** The "Trả tối thiểu / tháng" total counts, for a debt that has a next row, what is left on that row capped at what is owed, as its due card does; for any other debt it counts the minimum as before.
- **Nothing else changes.** No migration, no new query or endpoint, no word on a screen, and not the caps of the simulation (600 months, 30 digits).

## Acceptance criteria

The integration command needs `docker compose -f infra/docker-compose.dev.yml up -d --wait` first.

1. **AC-1:** WHEN debts have no rows, or only rows that are covered, THEN every existing simulation case and the S06 sample give what they gave. Automated: `pnpm test` (`packages/shared/src/debt.spec.ts`).
2. **AC-2:** WHEN the SPayLater rows are simulated on 2026-12-07 with no extra, THEN the debt is paid off in 3 months, in 2027-03, with 0 interest, and the projection is 1.158.619, 216.919, 116.919, 0. Automated: `pnpm test` (`debt.spec.ts`).
3. **AC-3:** WHEN rows are overdue or due this month, a month has no row on a debt with a rate, or rows end while something is still owed, THEN the first are paid in the first simulated month, the empty month accrues interest, and the minimum applies from the month after the last row. Automated: `pnpm test` (`debt.spec.ts`).
4. **AC-4:** WHEN a 28% card and the scheduled SPayLater run with an extra of 500.000 ₫ under either strategy, THEN the scheduled debt takes no extra while it has rows, and the debts are paid off in 2027-07 with 541.257 ₫ of interest. Automated: `pnpm test` (`debt.spec.ts`).
5. **AC-5:** WHEN the debts view is read for a workspace with a scheduled debt, THEN the strategies, the projection, and the months without extra follow the schedule, and the minimum total counts the next row. Automated: the integration command (`apps/api/test/integration/debts.int-spec.ts`).
6. **AC-6:** WHEN the plan dialog works out the debt-free month for a view with a scheduled debt, THEN it gives the month that the shared simulation gives for the same debts and extra. Automated: `pnpm test` (`apps/web/src/debts/copy.spec.ts`).
7. **AC-7:** WHEN the run ends, THEN ADR-075 and this spec exist, ADR-074 and its spec say that the simulation line is superseded, and `AGENTS.md` lists ADR-075. Inspection.
8. **AC-8:** WHEN the input of the simulation changes, THEN the API and the web compile against it. Automated: `pnpm typecheck`.

## Out of scope

A debt kind for buy-now-pay-later accounts and an optional minimum payment (a later run); converting the user's SPayLater debt; fees or interest worked out from the schedule; a change to any word on a screen; row-level security ([ADR-013](../decisions/ADR-013-workspace-isolation-rls.md)).
