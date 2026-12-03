# ADR-066: Archive and restore of a wallet

- Status: Accepted
- Date: 2026-12-04
- Supersedes: in [ADR-065](ADR-065-redesign-wallets.md#departures-from-the-boards), that "⋯" and "Đã lưu trữ" wait, and that a wallet cannot be removed

## Context

Run 5 of the [backend parts of the redesign](../specs/ui-redesign-backend.md) builds the part of item 5 headed "Archive and restore": the section "Đã lưu trữ" of S08-Wallets and the dialog M-WalletArchive. It is an automatic run of the [program record](../specs/ui-redesign-backend-runs.md): each choice below is the one the plan recommended, or one taken while building.

## Decision

### Data and API

- One migration adds `wallets.archived_at`, null while the wallet is active. No row is rewritten.
- `POST wallets/:walletId/archive` and `POST wallets/:walletId/restore` are for the owner alone, who alone changes the rules and goals that an archive stops.
- `GET wallets/:walletId/archive` is added beside what the spec names: it gives the dialog the refusal, or the number of rules and goals that the archive would stop. Any member may read it.
- The archive is refused, with nothing changed, for a balance other than 0, a live goal that holds its money in the wallet, or a debt on it with something owed. The answer is 409 with the path `balance`, `goal`, or `debt`.
- The archive sends the two counts that the dialog showed. If they no longer hold, it is refused with the path `counts`.
- In one transaction, the archive pauses the running rules of the wallet with the reason `wallet_invalid`, turns off the automatic contribution of each goal that takes from it, keeping its amount, day, and source, and dates the wallet.
- Restore clears the date, at any balance. The wallet takes its old place in the order. No rule and no contribution starts again.
- The work stands in `WalletArchiveModule`, which calls the services of the wallets, transactions, goals, and debts. In the wallet module itself it would close a cycle of imports.

### What an archived wallet takes

- No new transaction, quick-add item or pending item, recurring rule or resume of one, goal, contribution, automatic contribution, or debt payment: 400 on the field that names it. The leftover move of the budget is refused the same way.
- An edit of a transaction or a rule that already holds it passes, as does the undo of a delete, and an edit of a goal whose automatic contribution stays off.
- Every such write holds the wallet's row FOR SHARE (FOR KEY SHARE since [ADR-067](ADR-067-redesign-balance-adjustment.md#the-follow-ups-of-run-5)) and the archive holds it FOR UPDATE, so none passes between the check and the write. The archive locks the rules and goals before the wallet, as the jobs do.
- Quick add and the AI providers are given the active wallets only, so neither the default wallet nor a learned rule gives an item an archived one.

### The screens

- `GET wallets` lists every wallet with `archivedAt`, so old rows keep their wallet's name. An order still names every wallet.
- Every picker offers the active wallets, and an archived one only to the item that holds it. The wallet filter of `/transactions` lists an archived one only while it is chosen.
- The overview cards and the counts "N ví" and "{n} ví đang dùng" leave an archived wallet out. No figure of money changes: a counted archived wallet, at 0 when archived, stays in total assets and the asset series.
- From 768px a row of `/wallets` ends in "⋯" with "Lưu trữ ví"; on a phone the form "Sửa ví" holds it. A member is offered neither.
- The dialog is M-WalletArchive's. The sentence about rules and the one about goals appear only for a count above 0. A refusal says why and offers "Đóng" alone.
- "Đã lưu trữ" lists each with "Lưu trữ MM/YYYY" on the workspace's clock, and "Khôi phục" for the owner. The header counts both.

### The retry of an order

The "Thử lại" of a refused order of [ADR-065](ADR-065-redesign-wallets.md#the-screen-and-the-form) reads the list again and makes the same move in it, where it sent the same ids, which fail again once another member has added a wallet.

### Departures from the boards

| Drawn | Built |
| --- | --- |
| A gray tile and a faded row for an archived wallet | The wallet's own tile at 60% opacity; the words keep their contrast |
| "1 lịch định kỳ đang tạm dừng" on an archived row | Left out: the digits stand in their column |
| A link "Khôi phục" at the head of the section | "Khôi phục" on each row |
| ⋯ on an archived row, and "Sửa" | An archived wallet is not edited from the screen |
| A group "Đã lưu trữ" in a wallet list (FND-09) | Left out: the spec offers an archived wallet in no picker |
| "Huỷ" | "Hủy", as the product spells it |
| The download icon on "Lưu trữ ví" | The archive icon |

### Rejected

- **A status column or a table of archived wallets:** one date says both.
- **Refusing the archive of the last active wallet:** a condition that the spec does not have; a form without a wallet offers "Thêm ví".
- **A new pause reason:** `wallet_invalid` already says that the wallet cannot be used.
- **Counting on the client:** it would count from three lists that may be old.

## Consequences

- A paid-off card may be archived; a payment into it is refused until it is restored.
- An edit or an undo of an old transaction can move the balance of an archived wallet away from 0. It stays in the totals, and restore shows it again.
- A rule paused by an archive can be edited but not resumed until its wallet is changed or restored.
