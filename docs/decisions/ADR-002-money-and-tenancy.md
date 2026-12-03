# ADR-002: Money storage and workspace data isolation

- Status: Accepted
- Date: 2026-11-26
- Supersedes: —

## Context

Financial data must have no rounding errors and must never leak to another user. Later, families need to share data without a schema change.

## Decision

- **Money:**
  - Stored as `bigint` in the currency's smallest unit. VND has no fractional unit: 35.000 ₫ is stored as 35000.
  - Values are always positive; the direction lives in the `kind` column (expense, income, transfer; [ADR-067](ADR-067-redesign-balance-adjustment.md) adds the two kinds of a balance adjustment).
  - Never use floating-point numbers for money.
- **Rates:** interest rates and percentages are stored in basis points (integers): 28% = 2800.
- **Time:**
  - Use `timestamptz`.
  - Period closing and the "Hôm nay" (today) grouping follow the workspace timezone (default Asia/Ho_Chi_Minh).
- **Deletion:** soft delete with `deleted_at`, to support the 8-second undo and the audit log.
- **Multi-tenancy:**
  - Every business table has `workspace_id`; sign-up automatically creates a personal workspace.
  - The repository layer adds `workspace_id` to every query automatically.
  - PostgreSQL Row-Level Security is the second line of defense.
  - Neither the automatic filter nor Row-Level Security is built yet; [ADR-013](ADR-013-workspace-isolation-rls.md) defers both.
- **Wallet balance:** computed from transactions, not stored.

## Consequences

- All money arithmetic in the backend and frontend uses `bigint` or safe integers. Display formatting goes through `formatVnd()` in `packages/shared`.
- Adding a member to a workspace (family) only requires a new row in `workspace_members`.
- Balance queries need a suitable index on `transactions(workspace_id, wallet_id, occurred_at)`.
