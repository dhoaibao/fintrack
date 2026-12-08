# ADR-065: Wallets of one's own: the screen, the form, and the order

- Status: Accepted; [ADR-084](ADR-084-navigation-by-task.md) takes "Quản lý ví" out of the account menu: Ví of the side and of "Tài khoản" lead to the wallets, which mark Ví.
- Date: 2026-12-04
- Supersedes: in [ADR-048](ADR-048-redesign-overview.md#what-is-shown-in-place-of-what-the-boards-draw), that a wallet card takes the color of its type, that its digits are not shown, and that "Quản lý ví" and "Thêm ví" are hidden; in [ADR-047](ADR-047-redesign-app-shell.md), that "Quản lý ví" is closed; in [ADR-026](ADR-026-provider-empty-wallet.md) and [section 3 of the phase 2 spec](../specs/phase-2-ai-quick-add.md#3-parsing-quick-add-input), that the default wallet is the oldest

## Context

Run 4 of the [backend parts of the redesign](../specs/ui-redesign-backend.md) builds the part of item 5 headed "Screen, create, edit, order": the screen of S08-Wallets and the form of M-WalletForm, with a savings type, a color, the last four digits, a choice whether total assets count the wallet, and an order. Archive and restore are run 5, balance adjustment run 6, and the changes of a month run 8. It is an automatic run of the [program record](../specs/ui-redesign-backend-runs.md): each choice below is the one the plan recommended, or one taken while building, except the default wallet, which the user chose.

## Decision

### Data and API

- One migration adds to `wallets`: `color` (one of indigo, magenta, teal, slate, orange, sky, pink, or null), `last4` (four digits or null, always null on cash), `include_in_net_worth` (true), and `sort_order` (0); and it allows the type `savings`. No row is rewritten.
- Wallets list by `sort_order`, then age, then id, so wallets never ordered stay oldest first. A new wallet takes the largest place plus one, also one that a goal makes.
- `PUT wallets/order` names every wallet of the workspace once, or is refused. Creates and orders of a workspace take one advisory lock.
- `PATCH wallets/:walletId` takes any of name, type, color, last4, and counted. A name is checked as a new one only when it is sent, so a stored name with a comma stays. The opening balance and the credit limit are not edited. A type does not change to or from credit. A wallet made cash loses its digits.
- Any member of the workspace may create, edit, and order wallets, as before for create.
- `POST wallets` still takes a credit wallet; the form does not offer one.
- A null color is the color of the type: bank indigo, e-wallet magenta, cash teal, credit slate, savings sky.

### The first wallet of the order is the default

Chosen by the user. The add form, the rule form, and quick add (in the API and in the palette) take the first wallet of the order where they took the oldest. Until the first reorder, that is the same wallet.

### What an uncounted wallet leaves

Total assets, and every point of the chart of total assets (no longer drawn since [ADR-068](ADR-068-redesign-overview-cash-flow.md)), leave it out; a transfer between it and a counted wallet moves the total. "Thu", "Chi", the budget, the category figures, and the suggestions do not change.

### The screen and the form

- The screen is `/wallets`, S10 in [DESIGN.md](../DESIGN.md#s10-wallets), as S08 there is "First run". It is a sub-page on a phone, and the overview is its entry in the sidebar.
- "Quản lý ví" of the account menu leads to it; `FEATURES.walletManagement` is on. From 768px the overview has "Quản lý ví" and "Thêm ví" beside its total.
- "Tổng tài sản · N ví", here and on the overview, counts the counted wallets. "Tiền dùng hằng ngày" sums the counted wallets that are not savings, credit included, and names their types. "Tiết kiệm" sums the counted savings.
- The order changes by the grip of a row alone: a drag after 8px, a hold of 250 ms on a touch screen, or the keys, as the chain of AI providers does. A refused order goes back and says so, with "Thử lại".
- The form adds or edits a wallet. An edit has no balance field (superseded by [ADR-067](ADR-067-redesign-balance-adjustment.md), which adds one) and sends only what changed. A credit wallet shows its type locked.
- The wallet fields of the transaction form and the rule form end in "Thêm ví", which picks the new wallet. The goal and debt forms do not offer it, and the goal form's new wallet stays cash, bank, or e-wallet.
- `theme.css` gains `wallet-orange`, `wallet-sky`, and `wallet-pink`, the same in both themes. A wallet's color is on its card, its tile, and the dot beside its name.

### Departures from the boards

| Drawn | Built |
| --- | --- |
| The percent, "so với 01/11", and a change on each row and card | Nothing until run 8 (superseded by [ADR-069](ADR-069-redesign-overview-changes.md#the-total-and-the-wallets), which builds them) |
| ⋯ on a row and "Đã lưu trữ" | Nothing until run 5 (superseded by [ADR-066](ADR-066-redesign-wallet-archive.md), which builds both) |
| A balance that can be typed in an edit | Nothing until run 6; the preview shows the balance (superseded by [ADR-067](ADR-067-redesign-balance-adjustment.md), which builds it) |
| A sub-label of a wallet, such as "Tài khoản chính" | Not stored; an uncounted wallet says "Không tính vào tổng tài sản" there |
| "Ngân hàng, ví điện tử, tiền mặt" under "Tiền dùng hằng ngày" | The types that the figure sums |
| "Không tính vào ngân sách chi tiêu" under "Tiết kiệm" | Left out: the budget does not read wallets |
| "Kéo để đổi thứ tự hiển thị trên Tổng quan" | "Kéo để đổi thứ tự hiển thị": the order also holds in the pickers |
| No grip | A grip before the tile at every width |
| Tiles with an 11px radius | `radius-icon` |
| Columns of the type and the digits at every wide width | From 1024px; below, both stand under the name |
| An opening balance without quick chips | The money field of the other forms, with its chips |

### Rejected

- **The oldest wallet as the default still:** the order the user sets would not reach the forms.
- **A backfill of `sort_order`:** it rewrites every row for an order that age already gives.
- **Storing the color of the type at creation:** a changed type would keep the old color.
- **Refusing a credit wallet in `POST wallets`:** it breaks a call that the product has.
- **The whole row as the handle:** a drag would fight the press that edits on a phone.

## Consequences

- Quick add may name another default wallet after a reorder.
- The chart of total assets of the past changes when a wallet is marked uncounted: it shows the counted wallets of today over all time. (The chart is gone since [ADR-068](ADR-068-redesign-overview-cash-flow.md); the earlier total of [ADR-069](ADR-069-redesign-overview-changes.md) counts the same way.)
- Until run 5 a wallet cannot be removed (superseded by [ADR-066](ADR-066-redesign-wallet-archive.md): it can be archived).
