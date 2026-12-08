# UI redesign: the parts that need a backend

Status: implemented

Approved by the user on 2026-12-03. Its eleven items are built, the last by run 10 on 2026-12-08 ([ADR-083](../decisions/ADR-083-redesign-getting-started.md)).

## Goal

Build the eleven items of parts 13 and 14 of the [UI redesign](ui-redesign.md#parts-in-order). Each run builds the API, the shared schemas, the database, and the screens of a group of items, and turns them on ([ADR-061](../decisions/ADR-061-redesign-vertical-slices.md)). The runs and their decisions are in the [program record](ui-redesign-backend-runs.md).

## Rules for every run

- Money is `bigint` VND and positive; the direction lives in `kind`. Every business query is scoped by `workspace_id`.
- Screens follow the boards of the user's [design canvas](https://claude.ai/code/artifact/f56fb120-a2b3-4a26-863f-cc026ddb7132), in Light and Dark, at 1440px and 390px, with empty, loading, and error states. Each run brings the values and rules it needs into the repository, which stays the source of design.
- UI copy is Vietnamese without emoji. No figure is invented; a figure that cannot be computed is hidden.
- Migrations add columns and widen checks. They drop and rewrite no row.
- A new route sits behind the workspace guard. A departure from this spec, another spec, or an ADR gets a new ADR.
- Password reset follows [Better Auth with NestJS](../references/better-auth-nestjs.md#implications-for-this-repo).
- Every run passes `format:check`, `lint`, `typecheck`, `test`, `build`, and the browser suite; a run that changes the database or the API also passes the integration tests.

## Runs

| Run | Slug | Items |
| --- | --- | --- |
| 2 | `redesign-tx-menu-categories` | 7, 8 |
| 3 | `redesign-password-reset` | 6, 11 |
| 4 | `redesign-wallets` | 5: the screen, create, edit, order |
| 5 | `redesign-wallet-archive` | 5: archive and restore |
| 6 | `redesign-balance-adjustment` | 5: balance adjustment |
| 7 | `redesign-overview-cash-flow` | 1, 4 |
| 8 | `redesign-overview-changes` | 2, 3 |
| 9 | `redesign-workspaces` | 9 |
| 10 | `redesign-getting-started` | 10; closes this spec |

## 1. Cash-flow chart

- The overview insights give income and spending of each month, oldest first; the current month counts up to today. They cover the months that the asset series covers today: at most 12, none before the workspace.
- Transfers and balance adjustments count in neither figure.
- The chart takes the place of the total-asset chart, with paired Thu and Chi bars and 3T, 6T, and 1N.

- **AC-1:** The overview shows income and spending by month in the chosen range, equal to the sums of the workspace's transactions in its time zone; the total-asset chart is gone.

## 2. Monthly change of the total and of each wallet

- The total's change compares today's total assets with the total at the end of the same day last month, or of that month's last day, computed back from transactions. It shows the amount, the percent, and that date.
- The percent is hidden when the earlier total is zero or less; the whole change is hidden when the workspace did not exist on that date.
- A wallet's change is the sum of what moved in and out of it since day 1 of the current month, transfers and adjustments included. Its opening balance does not count.

- **AC-2:** The total and each wallet show the change of these rules, and show none where a rule hides it.

## 3. Trend lines and comparison chips

- Thu, Chi, and debt owed have a point for each of the last six months, the current one up to now. Budget left has a point for each of the last six budget periods: closed ones from their snapshots, the current one live.
- Past debt is computed back from what is owed and its payments. Editing what is owed moves the past of that line.
- A line with fewer than two points is hidden.
- The chips of Thu and Chi compare with the same days of last month; the chip of debt compares with the end of last month. A chip with nothing to compare with is hidden.

- **AC-3:** The four cards draw their lines and chips from these figures, with nothing invented for months or periods that do not exist.

## 4. Spending by category against last month

- Each category compares this month's spending with the same days of last month. The remark under the block names the category whose spending rose the most, with its percent. A category with nothing to compare with shows no percent.
- The suggestion `category_up` keeps comparing with the average of three periods ([ADR-039](../decisions/ADR-039-overview.md)), against the note of the board.

- **AC-4:** The block and its remark show the comparison; `category_up` behaves as before.

## 5. Wallets

### Screen, create, edit, order

- A screen at `/wallets` (board S08), opened from the account menu and the wallet row of the overview; "Thêm ví" in the pickers opens the wallet form.
- Types are cash, bank, e-wallet, credit, and a new type `savings` ("Tiết kiệm"). The type can change among the four that are not credit. A credit wallet is made by its debt: it is listed, its type is locked, and the form does not offer credit.
- New fields: color (one of the seven swatches of the board), last four digits (optional, exactly four digits, not for cash), counted in total assets (default yes), and order. Without a chosen color a wallet takes one by type: bank indigo, e-wallet magenta, cash teal, credit slate, savings sky.
- A wallet left out of total assets stays in lists and pickers, and is left out of the total, its change, and its past points. Thu, Chi, and the budget are not affected.
- The summary shows total assets, daily money (counted wallets other than savings), and savings. The line "Không tính vào ngân sách chi tiêu" of the board is not shown, as the budget counts every expense.
- Order changes by drag or keyboard and applies to every wallet list.
- API: create takes the new fields; `PATCH wallets/:walletId` edits; `PUT wallets/order` orders. The opening balance cannot be edited.
- The sub-labels under wallet names on the board are not built, as no field holds them.

- **AC-5:** A user can create, edit, and reorder wallets, including a savings wallet; colors, last digits, and order show wherever the boards draw them.
- **AC-6:** A wallet that is not counted changes total assets and daily money and nothing else.

### Archive and restore

- A wallet can be archived only at balance zero, while no goal holds its money in it and no unpaid debt uses it. Otherwise the API refuses and the screen says why.
- The same write pauses the recurring rules that use the wallet, and turns off the automatic contribution of a goal that takes from it. The dialog says how many of each. Restoring turns neither back on.
- An archived wallet is offered by no picker or quick add, and takes no new transaction. Old transactions keep it; an edit that keeps the wallet passes. Learned rules of quick add no longer fill it.
- The screen lists archived wallets with the month of archiving and "Khôi phục".
- API: `POST wallets/:walletId/archive` and `POST wallets/:walletId/restore`.

- **AC-7:** Archiving follows the conditions, pauses what the dialog says in one write, and hides the wallet from every picker; restoring brings it back.

### Balance adjustment

- Changing "Số dư hiện tại" in the wallet form records the difference as a transaction of a new kind, `adjustment_in` or `adjustment_out`, with a positive amount, no category, and the title "Điều chỉnh số dư".
- Adjustments count in wallet balances, total assets, and wallet changes. They count in no Thu, Chi, budget, cash flow, category figure, or suggestion.
- They show in the transaction list, can be deleted with undo, and cannot be edited, duplicated, or made into a rule.
- Credit wallets have no adjustment; what is owed is edited on the debt.
- API: the client sends the wanted balance; the server computes the difference in one write. No difference records nothing.

- **AC-8:** After an adjustment the wallet has the wanted balance, one adjustment shows in the list, and no income, spending, or budget figure moves.

## 6. Forgot password and new password

- "Quên mật khẩu?" on sign-in leads to `/forgot-password`; the mail leads to `/reset-password` (boards Auth-Forgot, Auth-ForgotSent, Auth-Reset).
- The link lives 30 minutes and works once. The answer is the same for a known and an unknown address. Sending again waits 45 seconds on the screen, and the server limits requests to 3 a minute for one address of the client.
- The new password follows the rule of sign-up and is typed twice. A reset ends every session of the account; the user signs in again. It does not mark the address verified.
- An invalid or expired link shows the error look of verification with a way to ask again.
- The eye in password fields and the hint about capitals and digits stay out ([ADR-056](../decisions/ADR-056-redesign-auth.md)).

- **AC-9:** A user can reset a password from the mail; the old password and every earlier session stop working.
- **AC-10:** Unknown addresses get the same answer, too many requests are refused, and a used or expired link changes nothing.

## 7. Custom categories

- "Tạo danh mục mới" in the category picker of the transaction form and the rule form opens a form: name, an icon of the existing category icons, one of the eight tints. Income or expense follows the picker.
- A category is top level. Its name has 1 to 100 characters and differs, ignoring case, from the other names of its kind in the workspace.
- The new category is selected after saving. A new expense category has no jar until mapped in the budget.
- There is no rename, recolor, or delete.
- API: `POST categories`. No migration.

- **AC-11:** A user can create a category from the picker and use it at once; a repeated name is refused with a message.

## 8. Duplicate, and a rule from a transaction

- The row menu of a transaction, and its detail, offer "Nhân bản" and "Tạo lịch định kỳ" beside edit and delete. "Đổi danh mục" of the board stays out.
- "Nhân bản" opens the add form filled from the transaction, dated now, without its split.
- "Tạo lịch định kỳ" opens the rule form filled as a monthly rule on the transaction's day; for a day after the 28th the form asks for one, as it does today. It is not offered for a transfer.
- Nothing is saved until the user saves. No API change.

- **AC-12:** Both entries open a filled form, and saving creates a transaction or a rule through the existing calls.

## 9. Create and switch workspaces

- The workspace box lists the user's workspaces and offers a new one, named in 1 to 100 characters. A user owns at most 5, the personal one included.
- A new workspace starts like the personal one: default wallet and categories, its creator as owner. There is no rename, delete, invitation, or new member right.
- The chosen workspace is kept on the device for each user. Without a usable choice the personal one is taken. Routes keep their names.
- Switching resets what belongs to the former workspace: open forms, the budget page, quick add, the command palette, and the notification list. Notification settings, AI providers, and budgets stay per workspace.
- API: `POST workspaces`.

- **AC-13:** A user can create up to 5 workspaces and switch between them; no screen shows or writes data of the former one after a switch.
- **AC-14:** A user cannot read or write a workspace they are not a member of.

## 10. Getting-started card

- The overview of a workspace shows "Bắt đầu với FinTrack" until its three required steps are done: a wallet (the default one counts), a first transaction, and a budget method. "Kết nối AI" is a fourth, optional step.
- Each step is read from existing data and leads to the wallet screen, the add form, the budget, or the AI providers. Nothing is stored and there is no dismiss.

- **AC-15:** The card shows the true state of the four steps and disappears once the three required ones are done.

## 11. Email lock

- On notification settings, an unverified address shows the email switches off and locked, with a button that sends the verification mail again. No API change.
- Sign-in already requires a verified address, so the lock is a safeguard that users should rarely see.

- **AC-16:** With an unverified address the email switches cannot be turned on and the mail can be sent again; with a verified one nothing changes.

## Out of scope

- Invitations, member rights, renaming or deleting a workspace.
- Renaming, recoloring, or deleting a category.
- Export, "Lịch", "Chi tiết", "Ghi nhớ đăng nhập", the password eye, the drag handles of "Tùy chỉnh", the badge beside "Nợ", and selecting several transactions.
- Changing a password while signed in, and listing or ending sessions.
- Deployment, a push, or a pull request.
