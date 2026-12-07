# ADR-037: Debts

- Status: Accepted; [ADR-053](ADR-053-redesign-debts.md) rebuilds the screens.
- Date: 2026-11-30
- Supersedes: parts of the [architecture spec](../specs/architecture.md#data), in the data of debts: no balance is stored.

## Context

Slice 4 of [Phase 3](../specs/phase-3-financial-planning.md) builds requirement 5 and screen S06: three kinds of debt, the repayment order, a simulation of Avalanche against Snowball, and recording a payment.

On 2026-11-30 the user asked for the rest of phase 3 to be built by recommendation, without further questions. Slice 4 is approved and these decisions are accepted under that instruction. The user did not review them item by item.

The slice is three changes: 4a the backend and the simulation, 4b the screens that read, and 4c the forms and the money actions.

## Decision

### What is owed

- **The amount owed is worked out on each read.** No column holds a running balance.
  - A credit card: `owed_base` minus the ledger balance of its credit wallet. Charges and transfers on the card count by themselves.
  - A loan: `owed_base` minus its linked payment transactions that are not deleted.
- `owed_base` is a signed starting figure, like a wallet's opening balance. It is set when the debt is created, and again when the owner states the amount owed from a statement: base = stated amount + the card wallet's balance, or + the linked loan payments.
- An amount below zero reads as zero.
- A card needs it because a wallet's opening balance cannot be negative, so the debt that a card already has sits in `owed_base`.
- A loan has no wallet, so only the payments recorded on the debt count. Interest is not split from the principal; the owner corrects the amount from the statement.

### Kinds

- **Credit card:** its own credit wallet, which holds the limit; a statement day, a due day, and a minimum payment. The wallet is picked or created in the same request, and no other live debt may use it. A partial unique index keeps this, and losing that race is `409`.
- **Installment loan:** principal, lender, minimum, and due day.
- **Personal loan** (from someone the owner knows): principal, an optional lender, and an optional minimum and due day.
- Each has a name, a look, and a yearly rate in basis points, 0 to 10000.
- Deleting a debt keeps its wallet, its payment links, and every transaction. There is no undo.

### Recording a payment

- A card: one transfer with `source` `transfer` from the chosen wallet into the card wallet, because what the card bought is already an expense.
- A loan: one expense with `source` `manual` in an expense category that the owner picks, linked to the debt.
- When the screens speak of a debt's payments (the last one, the cycle, this month), a card's are all the transfers into its wallet, however they were entered, and a loan's are its linked expenses.
- The title is the debt's name, and it is dated now.
- The amount is at most the amount owed, checked under a lock on the debt. The paying wallet is not a credit card.
- Editing or deleting the transaction later changes the amount owed.

### The simulation

- Pure functions in `packages/shared`, in integer đồng and basis points only.
- **Interest** of a month = balance × yearly basis points / 120000, rounded half up, on the balance at the start of the month. A card pays none in a month whose payment covers that balance.
- **Payments** start the month after the current one. Each month pays all the starting minimums plus the extra amount: the minimums first, then the rest in the order of the strategy, so a paid-off debt's minimum goes on to the next. A debt with a payment schedule pays its rows instead, outside this budget ([ADR-075](ADR-075-debt-schedule-simulation.md)).
- **Order** is fixed at the start. Avalanche: highest rate first. Snowball: smallest amount first. Ties keep the order of creation. A debt that owes nothing is left out and listed last as paid.
- The debt-free month is the current month plus the months it took. Past 600 months, or a total above the 30-digit cap of the totals ([ADR-032](ADR-032-budget-slice-1.md)), there is no debt-free month and no total interest.
- Every figure that is summed or derived travels as a total of up to 30 digits, so no accepted entry makes the answer fail ([ADR-036](ADR-036-goals-and-funds.md)).
- On the sample of the S06 artboard, with 500.000 ₫ extra, Avalanche costs less interest than Snowball and is debt-free no later (phase AC-3). The artboard's own figures (09/2027, 1.940.000 ₫, 370.000 ₫) are drawn, not computed, and are not followed.

### Due dates

- The next due date is the first date from today with the due day, moved to the month's end when the month is shorter.
- A debt is paid for the cycle when a payment falls after the previous due date.

### API

- `GET` and `POST /api/workspaces/:workspaceId/debts`, `PATCH` and `DELETE /debts/:debtId`, `POST /debts/:debtId/payments`, and `PUT /debts/plan`.
- The strategy (Avalanche to start) and the extra monthly amount (0 to start) are stored for each workspace in `debt_settings`. The view gives both strategies' results, the chosen one's projection month by month, and its months without the extra.
- Members read. Only the owner writes (`403`). A debt that is unknown, deleted, or of another workspace is `404`; a refused value is `400`. Every write but the delete answers with the new view.
- The `debt` module reads only its three tables. Wallets, balances, and payment transactions come through exported services. Slice 4 adds no job and no query across workspaces.
- Slice 5 adds the due reminders: the module's one id-only query for workspaces with a live debt that has a due day, and an exported method listing each debt's next due date, amount due, and whether it is paid.

### The screens (4b)

S06 follows the `S-Debts-Desktop` artboard and the `S-Debts-Mobile` artboard.

- One debt has its own route, `/debts/{debtId}`, on both layouts: a narrow column under the shell on a wide screen, and on a phone its own header with back, without the shell header and the bottom bar.
- **The due card** shows the unpaid debt with the nearest due date: "{name} đến hạn dd/mm", then for a card "Trả đủ {owed} để không bị tính lãi {apr}/năm.", and for a loan "Trả tối thiểu {min}.". With none, the extra card fills its place.
- The badge "tháng này" is the total of the payments recorded this calendar month, and is hidden when zero.
- A debt's priority box: for the first, "Ưu tiên số 1 theo {chiến lược}" with its reason ("lãi cao nhất" or "nhỏ nhất") and, for a card with a due date, the month of interest it avoids (a Trả sau too, since [ADR-078](ADR-078-pay-later-interest-hint.md)); for the others, "Ưu tiên số N theo {chiến lược}".
- The looks are card (peach), vehicle (mint), book (violet), and gift (pink). A card's bar shows the used part of its limit, a loan's the paid part, rounded down.
- The chart is inline SVG of the chosen strategy's projection, from this month to the debt-free month, with up to 6 month labels a fixed number of months apart, each under its month; the last month has a label only when the step reaches it, and the badge names it. A phone's chart has no labels.
- A debt's detail also has "Bên cho vay" when a loan has a lender, which the artboard shows only in the list.
- On a phone, the line under the first debt's name wraps to a second line beside its tag, so the due date is never cut.
- Names are shown in full, so the order chips of a strategy are longer than the drawn short names and may wrap.
- A debt paid in its current cycle is not on the due card, so the card may show another debt than the artboard's.
- Left out or changed from the canvas: "Nhắc tôi" until slice 5; "Sắp xếp lại", because the order follows the strategy; the "Tự trừ từ" row, because there is no automatic debit (the due day shows, and a card's statement day); the "18 kỳ" and "· 0%" subtitles (the lender shows).
- States the artboards do not draw: paid debts last with "Đã trả xong" and no rank; a labelled skeleton; "Không tải được khoản nợ. Vui lòng thử lại." with "Thử lại"; an empty screen with words for the owner and for a member; "Không tìm thấy khoản nợ này."; and a line when there is no debt-free month.
- In 4b no control writes, and the strategy control is off. 4c adds the writes.

### The owner's actions (4c)

- "Thêm khoản nợ" in the header; the strategy cards, or the phone's segment, choose the strategy; the extra card opens its amount; the due card and the detail record a payment; the detail edits.
- The phone artboard has no extra amount, so its strategy card gains the row "Trả thêm mỗi tháng · {amount}".
- A payment starts with a card's amount owed, or a loan's minimum capped at what is owed; the first wallet that is not a credit card; and for a loan, the category of its last payment, or none, which is then required.
- The edit form's "Dư nợ hiện tại" states the amount owed, to be copied from the latest statement.
- Forms are a dialog on a wide screen and a sheet on a phone ([ADR-007](ADR-007-overlay-components.md)). The rate is typed as a percent with up to 2 decimals.
- Delete asks first, and says that the wallet and the transactions stay and that there is no undo.
- A refused field shows its message; `403` shows a notice; `404` returns to the list with "Không tìm thấy khoản nợ này."; `409` says the wallet is already used ([ADR-008](ADR-008-api-error-contract.md)).
- A member sees no control that writes.
- The forms are not drawn, and use the app's own controls. A form that is taller than the screen scrolls.
- A debt's kind and a card's wallet are chosen when the debt is added, and cannot change. Delete is at the bottom of the edit form.
- An edit sends only what differs from what the form opened with, so a read that arrives while it is open overwrites nothing.
- The API takes the strategy and the extra amount together, so every change of one reads the other from the server as it is sent, also by a "Thử lại" pressed at any later time. Nothing is sent when the server already holds the change, or when the extra amount was saved without being touched. An amount that was typed again is a choice, also when it equals what the screen read, so it is checked against the server and sent when the server holds another. A change made on another device between that read and the write, a few milliseconds, can still be lost.
- One write runs at a time across both debt screens, and a form stays open until its write has been answered, so a second payment cannot be sent by closing and reopening it, or by going back while it is on its way. A payment has no idempotency key: after a lost answer, the owner checks the amount owed before sending it again.

## Consequences

- A loan's amount owed drifts from the lender's when interest accrues, until the owner states it again.
- A card's amount owed is only right when its charges and payments are recorded on its wallet.
- Deleting a debt does not delete its wallet, which stays among the wallets.
- RLS is still deferred ([ADR-013](ADR-013-workspace-isolation-rls.md)); its policies must cover the three debt tables.

## Rejected

- **A stored balance:** deleting a payment would not restore it.
- **A wallet for every loan:** loans would fill the wallet lists and quick add, installments would not count as spending, and the opening balance would have to be negative.
