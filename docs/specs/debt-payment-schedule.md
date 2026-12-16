# Debt payment schedule

Status: implemented

## Goal

Let a debt carry a schedule of upcoming payments, each a date and an amount, so that a debt whose bills differ from month to month, or skip a month, shows the right next payment and sends the right reminder. [ADR-037](../decisions/ADR-037-debts.md) models a due date as one day of the month and one minimum payment, which cannot say "nothing is due this month".

The case that raised it is a Shopee SPayLater account kept as a credit card: 0% interest, due day 10, owed 1.158.619 ₫, whose remaining bills fall on 10/01, 10/02 and 10/03/2027. On 2026-12-07 the app says "Đến hạn 10/12 · Trả đủ 1.158.619 ₫" and a reminder would follow, though nothing is due on 10/12. See [ADR-074](../decisions/ADR-074-debt-payment-schedule.md).

## Requirements

- **A schedule is a list of rows.** Each row has a due date and an amount in whole đồng, above 0 and within the cap of one amount. A debt has none, or any number up to 24. A date appears once. Every kind of debt may have one. The owner replaces the whole list in one write; an empty list clears it. Dates must be on or after the workspace's today when saved. A debt that has no schedule behaves exactly as it does today.
- **What is owed stays derived** ([ADR-037](../decisions/ADR-037-debts.md#what-is-owed)). Progress through the schedule is worked out on each read. When the schedule is saved, the debt keeps one figure, the payments counted so far; progress is the payments counted now less that figure, never below 0. Payments are those of ADR-037: a card's transfers into its wallet, a loan's linked expenses. New charges on a card do not move the schedule. _Superseded in part by [ADR-097](../decisions/ADR-097-pay-later-schedule-moves-owed.md): on a Trả sau, a save that changes rows with something left moves what is owed by the difference._
- **Payments cover rows from the oldest.** With the rows in date order, row _i_ has left = clamp(sum of amounts up to _i_ less the progress, 0, its amount). The next row is the first with something left. Its amount due is the lesser of what is left and what is owed. Deleting or editing a payment recorded after the save changes the rows on the next read; one recorded before the save shifts them, and the spec accepts that.
- **The due card, the reminder, and the overview follow the schedule.** While a row has something left, the debt's next due date is that row's date and its amount due is that row's. A row that is past and unpaid stays the next one and is shown as overdue ("Quá hạn"); it triggers no new reminder, as today. When no row has anything left, or there are none, the day-of-month rule of ADR-037 applies unchanged. The reminder keeps its key, the debt and the due date, so the notification table does not change. The one query that finds workspaces with due debts also selects those with schedule rows, and still reads workspace ids only ([ADR-034](../decisions/ADR-034-recurring-rules-backend.md#finding-due-work)).
- **Words.** The due card of a scheduled debt says "Trả {số tiền} theo lịch trả." in place of "Trả đủ {dư nợ}." The priority box leaves out "Lãi cao nhất." for an Avalanche rank on a debt with 0% interest.
- **The screen.** The debt's page lists its schedule, with each row's date, amount and what is left, and the owner edits it in a dialog or a sheet ([ADR-007](../decisions/ADR-007-overlay-components.md)). The debts list shows the next row's date in place of the due day. The payment form starts from the amount due. The pattern for the schedule list and its editor is drawn in `docs/DESIGN.md` before it is built.
- **The simulation is unchanged.** Avalanche and Snowball keep using the minimum payment; the schedule does not enter them. ADR-074 records that. _Superseded by [debt-schedule-simulation](debt-schedule-simulation.md) and [ADR-075](../decisions/ADR-075-debt-schedule-simulation.md): the simulation reads the schedule._
- **Who writes.** Only the owner (`403`). A debt that is unknown, deleted, or of another workspace is `404`; a refused value is `400` and stores nothing. Every query is scoped by `workspace_id`.
- **Docs.** The data section of [architecture](architecture.md#data) gains the table. The decisions index and the Read-before list of `AGENTS.md` gain ADR-074.

## Acceptance criteria

The integration commands need `docker compose -f infra/docker-compose.dev.yml up -d --wait` first.

1. **AC-1:** WHEN a debt has schedule rows and today is before the first one, THEN its next due date is the first row with something left and its amount due is that row's left amount capped by what is owed, never a day-of-month date. Automated: `pnpm test` (`packages/shared/src/debt.spec.ts`); `DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack pnpm test:integration` (`apps/api/test/integration/debts.int-spec.ts`).
2. **AC-2:** WHEN no row falls within 3 days, THEN no reminder, suggestion, or upcoming item is made for the debt; WHEN one does, THEN exactly one is made, keyed by debt and date, with that row's amount. Automated: the integration command (`notifications.int-spec.ts`); `pnpm test` (`packages/shared/src/insight.spec.ts`).
3. **AC-3:** WHEN payments recorded after the save are added, partly paid, or deleted, THEN the rows are covered from the oldest and the next read shows it. Automated: `pnpm test` (`debt.spec.ts`); the integration command (`debts.int-spec.ts`).
4. **AC-4:** WHEN a debt has no schedule, or every row is covered, THEN its due date, paid-this-cycle flag, amount due, and simulation are as before. Automated: `pnpm test` and the integration command with the existing debt and notification cases unchanged, the S06 sample of `debt.spec.ts` among them.
5. **AC-5:** WHEN a member writes a schedule THEN `403`; WHEN another workspace's or a deleted debt is named THEN `404`; WHEN dates repeat, an amount is not above 0 or is above the cap, a date is before today, or there are more than 24 rows THEN `400` and nothing is stored. Automated: the integration command (`debts.int-spec.ts`).
6. **AC-6:** WHEN the migration runs, THEN the new table exists with a `workspace_id` foreign key, an `int8` amount, and its checks. Automated: the integration command (`migrations.int-spec.ts`).
7. **AC-7:** WHEN the owner enters a schedule on a wide screen or a phone, THEN the due card and the debt's page show the next row, and the payment form starts from its amount. Automated: `pnpm test` (`apps/web/src/debts/debts-page.spec.tsx`, `debt-actions.spec.tsx`); `docker compose -f infra/docker-compose.dev.yml up -d --wait && DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack pnpm test:e2e` (`apps/e2e/tests/debts-actions.spec.ts`).
8. **AC-8:** WHEN Avalanche ranks a debt with 0% interest first, THEN its priority box has no "Lãi cao nhất." Automated: `pnpm test` (`apps/web/src/debts/copy.spec.ts`).

Worked example, with the rows 10/01/2027 941.700, 10/02/2027 100.000 and 10/03/2027 116.919 (the last two split is only an illustration): on 2026-12-07 the due card reads 10/01 with 941.700 and nothing is due on 10/12; on 2027-01-08 one reminder is made for 10/01; after 500.000 is paid, the 10/01 row has 441.700 left; deleting that payment puts it back to 941.700.

## Out of scope

A kind of debt for one provider; reading data from Shopee or any lender; the simulation using the schedule (a later slice); a stored running balance; fees, penalties, or interest worked out from the schedule; a schedule on a debt that is paid off; changes to the notification table or its keys; row-level security ([ADR-013](../decisions/ADR-013-workspace-isolation-rls.md)).

## Open points

- The wording of the schedule editor and its place in `docs/DESIGN.md`; if the standard has no pattern, `b-design` draws it first.
- The cap of 24 rows is a proposal that fits the longest SPayLater term; the user may change it.
