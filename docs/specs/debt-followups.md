# Debt follow-ups

Status: implemented

## Goal

Hold the small issues that the debt runs of 2026-12-07 found and deferred, so that a later run can fix them together. Each was found by the independent review of its run and recorded in that run's follow-ups; none broke an acceptance criterion. Sources: [ADR-074](../decisions/ADR-074-debt-payment-schedule.md) (schedule), [ADR-075](../decisions/ADR-075-debt-schedule-simulation.md) (simulation), [ADR-076](../decisions/ADR-076-debt-pay-later-kind.md) (Trả sau kind), [ADR-077](../decisions/ADR-077-debt-pay-later-purchase.md) (Trả sau purchases).

## Outcome

The run `debt-followups` of 2026-12-07 fixed items 1 to 17. For item 8 the user chose to give a Trả sau with a rate the interest hint ([ADR-078](../decisions/ADR-078-pay-later-interest-hint.md)); for item 3, one sentence for the refusals of the server's caps, as the form already holds a sum below the price and the allowed counts. Items 18 and 19 stay known limits, unchanged.

## Requirements

**Screens and words**

1. **A Trả sau's rate leaks into other kinds.** In the new-debt form, choosing "Trả sau" fills the rate with 0; switching back to another kind keeps it, so a card or loan can be saved at 0% without a typed rate (`apps/web/src/debts/debt-form.tsx`, the kind segment). Clear the prefilled 0 when leaving Trả sau, unless the owner typed it.
2. **A card's statement day stays after switching to Trả sau.** The bill-day select then holds a value that is not one of its options (`debt-form.tsx` never resets `statementDay` on a kind change). Reset it on a kind change.
3. **Refusals on `installments` all read as "below the price".** In "Mua trả sau", a server refusal for more than 24 rows, a row above the cap, or the fee above the cap shows "Tổng các kỳ phải ít nhất bằng giá món." (`FORM_FIELDS.purchase.installments` in `use-debt-actions.tsx`). Give those refusals their own path or words.
4. **A bad fee category is shown on the item's category.** `TransactionService.createDebtPurchase` reports `categoryId` for the fee expense too, and server field errors in `purchase-form.tsx` are not cleared when the field changes. Report the fee's error on `feeCategoryId` and clear errors on change.
5. **"Ví của thẻ đã lưu trữ" for a Trả sau.** A payment into an archived Trả sau wallet uses the card's words (`FORM_COPY.cardArchived`).
6. **A past next row is not red in the debts list.** DESIGN.md S06 says "Quá hạn dd/mm" is in `danger`; the table row, the phone row, and the total-card tile keep their usual colors (`debt-parts.tsx`).
7. **Schedule card details differ from DESIGN.md.** The next row's date is `font-semibold` where S06 says medium weight (`schedule-card.tsx`), and its 12px radius is missing from the list of radii outside the scale in DESIGN.md.
8. **No interest hint for a Trả sau with a rate.** `priorityOf` gives "Trả đủ trước … để không mất … tiền lãi" to cards only (`copy.ts`), though a Trả sau cleared in a month is simulated without interest. Decide whether it should.

**Code and docs**

9. **One rule written twice.** "The next row's left, capped at owed" is in `amountDue` and again in `totals.minPayment` of `debt.service.ts`; call `amountDue` there.
10. **`rowPlanOf` runs twice per debt** in `simulateDebts` (`packages/shared/src/debt.ts`); derive `joined` from `rows`.
11. **Spec wording.** `debt-schedule-simulation.md` says the minimum total counts the row's "amount"; the code and ADR-075 use what is left on it.
12. **ADR-037 has no pointer to ADR-075** on the line of its fixed simulation budget.
13. **Spec statuses.** `debt-schedule-simulation.md`, `debt-pay-later-kind.md`, and `debt-pay-later-purchase.md` still say `approved`; mark them `implemented`.

**Tests**

14. **A test name says more than it checks.** "asks a new card for none of that, and closes after it" (`debt-actions.spec.tsx`) never saves a card; and no web test covers a refused Trả sau create.
15. **No unit case for rows that add up to more than what is owed** in the simulation (`debt.spec.ts`).
16. **No purchase test on a deleted debt.** AC-5 of the purchase spec lists it; `lockDebt` already answers `404`.
17. **A flaky timing test.** `apps/eval/src/label-file.spec.ts` "is read in time: short label lines" (limit 2 s) took 2.8 s under the parallel `pnpm test` in two runs, then passed on a rerun. Make it stable under load, or run it apart.

**Known limits, kept**

18. **An overpaid Trả sau.** When the wallet balance is above the stated base, what is owed reads 0; a purchase then raises owed by less than its installments, while the rows hold their whole amounts. The rebase of ADR-077 keeps the sum of what is left right.
19. **A recreated debt may be reminded twice** for a due date already reminded under the old debt, since the reminder key holds the debt id (inferred in ADR-076, not checked).

## Acceptance criteria

The run `debt-followups` grouped items 1 to 17 into eight criteria, each with its test or, for the docs, an inspection: the kind switch of the new-debt form, the refusal words of a purchase and a payment, the error path of a fee category and a purchase on a deleted debt, the overdue color and the schedule card weight, the interest hint, the simulation with rows above what is owed, the eval timing bound, and the docs.

## Out of scope

Anything that changes the rules recorded in ADR-074 to ADR-077.
