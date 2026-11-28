# ADR-010: Optional transaction title column

- Status: Accepted
- Date: 2026-11-27
- Supersedes: —

## Context

[The target architecture](../specs/architecture.md) originally listed `transactions` columns as `kind, amount, wallet_id, to_wallet_id, category_id, occurred_at, note, source, ai_parse_id, deleted_at`, with no separate `title` column.

However, the S03 and S01 canvas artboards (`S-Tx-Desktop`, `S-Tx-Mobile`, `S-Overview-Desktop`, `S-Overview-Mobile`) show a short primary label (such as `"Lẩu Manwah"`, `"Highlands Coffee"`, `"Lương tháng 11"`) separately from the secondary `note` line (`"Liên hoan cuối tháng"`, `"Cà phê sáng"`). Storing both in `note` would prevent users from entering a distinct short title and optional longer note, and would force ad-hoc parsing on the client.

## Decision

- **Add `transactions.title`:** Add a nullable `text` column `title` on `transactions` (matching `note` with no database check constraint), keeping existing rows and callers working with `null` when omitted.
- **Shared validation:** In `packages/shared` (`createTransactionInputSchema`, `updateTransactionInputSchema`, `transactionSchema`), accept an optional `title` trimmed to 1–100 characters (matching `walletNameSchema` length) and encode/decode `title: string | null` on responses. Blank-after-trim or overlong values fail validation at path `title`.
- **UI fallback:** When `title` is `null` (legacy or quick entries without a title), the UI displays the category name, or `"Chuyển ví"` for transfers.

## Consequences

- `docs/specs/architecture.md` is updated to include `title` in the `transactions` data table.
- Existing API callers and seeded/migrated rows without `title` remain backward compatible (`title: null`).
- Phase 2 AI quick-add parsing (`ai_parses` -> transaction creation) can populate `title` directly without another schema migration.
