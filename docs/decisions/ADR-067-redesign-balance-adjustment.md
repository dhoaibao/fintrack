# ADR-067: A balance set by hand is recorded as an adjustment

- Status: Accepted
- Date: 2026-12-04
- Supersedes: in [ADR-002](ADR-002-money-and-tenancy.md#decision), that `kind` is expense, income, or transfer; in [ADR-065](ADR-065-redesign-wallets.md#the-screen-and-the-form), that an edit has no balance field; in [ADR-066](ADR-066-redesign-wallet-archive.md#what-an-archived-wallet-takes), that a write which names a wallet holds it FOR SHARE

## Context

Run 6 of the [backend parts of the redesign](../specs/ui-redesign-backend.md#balance-adjustment) builds the part of item 5 headed "Balance adjustment". It also fixes the three follow-ups that the review of run 5 deferred to it. It is an automatic run of the [program record](../specs/ui-redesign-backend-runs.md): each choice below is the one the plan recommended, or one taken while building.

## Decision

### Data and API

- Two transaction kinds are added, `adjustment_in` and `adjustment_out`. The amount is positive and the kind holds the direction. A row has no category, no second wallet, and no split; its title is "Điều chỉnh số dư" and its source `manual`.
- One migration widens `transactions_kind_check` and `transactions_kind_shape_check`. No row is rewritten.
- `PATCH wallets/:walletId` takes an optional `balance`, from 0 to the largest amount of one entry, with the other fields. The server reads the balance, and records the difference, in the transaction that holds the wallet's row FOR UPDATE. No difference records nothing.
- It is refused, with nothing changed, for a credit wallet, an archived wallet, or a difference above the largest amount of one entry: 400 `VALIDATION_FAILED` on `balance`.
- Any member may set a balance, as any member may record a transaction.
- `POST transactions` and quick add do not make an adjustment. `PUT transactions/:id` of one is 409 `CONFLICT`. Delete and undo work as for any transaction.

### What counts an adjustment

| Counts it | Does not |
| --- | --- |
| The balance of the wallet, total assets, and each point of the chart of total assets (no longer drawn since [ADR-068](ADR-068-redesign-overview-cash-flow.md); the series stays in the API), without the uncounted wallets | "Thu" and "Chi" of a month, the sums of a day, the budget, the category figures, and the suggestions |

Each sum names the kinds that it adds and takes away, so a later kind enters none by default. The change of a wallet, which run 8 builds, counts adjustments, as the spec says.

### The screens

- "Sửa ví" of a wallet that is not credit has "Số dư hiện tại" where the add form has "Số dư ban đầu", with the hint of M-WalletForm-Mobile. It starts at the balance, or empty for a balance below 0 or above the largest amount of one entry. The preview follows it.
- The balance is sent only when the field holds a value other than the one it opened with, so a balance read before another write does not take that write back. An empty field leaves the balance. After a save that sends one, every read of the workspace is made again.
- A row of an adjustment has the scale icon on the tint of a transfer, "Điều chỉnh tăng" or "Điều chỉnh giảm" in the place of the category, and the amount signed + or − in the text color.
- Its menu holds "Xóa giao dịch" alone. Its detail has "Xóa" without "Sửa", duplicate, or a rule.
- It stands under "Tất cả", the filter of its wallet, and the latest rows of the overview. No chip of a kind holds or counts it, "Chưa tính N lượt chuyển ví" counts transfers alone, and a category filter leaves it out.

### The follow-ups of run 5

- A write that only names wallets now holds them FOR KEY SHARE. Archive, restore, and a balance edit hold a wallet FOR UPDATE and still wait for it. A reorder, which updates no key, no longer waits, so it cannot deadlock with a write that locks several wallets one by one.
- A new schedule for a rule that is not paused is checked as for any wallet, so a rule that has ended on an archived wallet gets no next date: 400 on `walletId`.
- An amount owed above 0 is refused on a card whose wallet is archived, on `owed`. A payment to such a card is refused on `card`, and the screen says to restore the wallet.

### Departures from the boards

| Drawn | Built |
| --- | --- |
| "Số dư hiện tại" without quick chips | The money field of the other forms, with its chips, as for the opening balance of [ADR-065](ADR-065-redesign-wallets.md#departures-from-the-boards) |
| No row, menu, or detail of an adjustment | As under "The screens" above |

### Rejected

- **A route of its own for the balance:** one save of the form would be two requests.
- **A signed amount, or a title that holds the direction:** money is positive, and the kind says the direction.
- **Several rows for a difference above the largest amount:** one change would show as many.
- **A fourth chip:** the spec adds none, and an adjustment is rare.
- **An amount kind of its own in `packages/ui`:** the signs of income and spending with the text color say it.
- **Locking all wallets in order before every write:** each writer would have to know all of its wallets first.

## Consequences

- The opening balance stays as stored. A wallet that was set up wrong is corrected by an adjustment, which the history shows.
- An adjustment is dated at the time it is made; it cannot be moved to another day.
- Undo of a deleted adjustment restores it also on a wallet that has since been archived, which then no longer shows 0.
- A card's owed amount is still edited on its debt, never by an adjustment.
