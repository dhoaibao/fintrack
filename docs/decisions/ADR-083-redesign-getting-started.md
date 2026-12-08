# ADR-083: The getting-started card

- Status: Accepted
- Date: 2026-12-08
- Supersedes: in [ADR-048](ADR-048-redesign-overview.md), the card of a new account among the parts hidden until they have data.

## Context

Item 10 of the [backend spec](../specs/ui-redesign-backend.md#10-getting-started-card) puts "Bắt đầu với FinTrack" on the overview of a workspace until a wallet, a first transaction, and a budget method are there, with "Kết nối AI" as an optional fourth step. Each step is read from existing data; nothing is stored and there is no dismiss. Run 10 of the [program record](../specs/ui-redesign-backend-runs.md), the last one, builds it. The board of the card is not in the repository. On 2026-12-08 the user chose the read of the transaction step, what counts as done, and the look and place, and took the recommendations of b-planner for the rest.

## Decision

### The read

- No read the overview makes says whether a workspace has any transaction: `/overview` holds this month and today, the cash flow of the insights leaves out transfers and adjustments and goes back at most 12 months, and the transaction list without dates returns every row.
- `GET /api/workspaces/:workspaceId/overview/getting-started` answers `{ transaction }` (`gettingStartedSchema`): whether the workspace has a transaction that is not deleted, of any kind, adjustments included. It is one select with `limit 1`, scoped by `workspace_id` (`TransactionService.hasAny`), behind the `WorkspaceGuard` of the overview controller. `/overview` and its insights do not change.
- The other steps come from reads the client already keeps: the wallets, the budget view, and the AI providers.

### What counts as done

- **Ví:** at least one wallet that is not archived. The default wallet counts.
- **Giao dịch:** the answer of the read above.
- **Ngân sách:** the budget view has a plan, draft or active.
- **Kết nối AI:** at least one provider profile that is on. It is optional: the card goes once the other three are done, whatever this step says.
- Saving, deleting, or undoing a transaction reads the step again with the other figures of the overview, so the card follows without a reload. Each workspace has its own card ([ADR-082](ADR-082-redesign-workspaces.md)).

### Loading and failure

The card shows only once the first read of all four has landed, and not at all while one of them runs or after one of them fails. A later read that fails keeps the last answer, as every block of the overview keeps its last read. It has no placeholder and no error of its own: the wallets and the budget already show theirs, and a card that came and went would flash on a workspace that is set up.

### The look and the place

- A block card of F03, full width: from 768px at the top of the content, above "Tổng tài sản"; below 768px after the wallet cards and before "Tháng này". It is not a block of "Tùy chỉnh", and nothing hides it.
- The title "Bắt đầu với FinTrack" over "Đã xong {n}/3 bước cần thiết" in `text-caption` `text-muted`.
- Four rows, one column, two from 1024px, each at least 56px, `radius-control` with a `border` stroke: a 36px icon box of `radius-icon`, `success-soft` with a `success` check when done, `primary-soft` with the step's icon in `primary` when not; the title in `text-body` 600 over its line in `text-caption` `text-muted`. A step that is not done is one link or button named by its title, ending in a chevron, `surface-2` under the pointer; a done step says "Đã xong" in `success` and does nothing. The AI row carries "Không bắt buộc", a badge of `radius-badge` on `surface-2` in `text-caption` 600 `text-2`.
- The steps: "Tạo ví" ("Ví mặc định cũng được tính.") leads to the wallets; "Ghi giao dịch đầu tiên" ("Một khoản thu, chi hoặc chuyển ví.") opens "Thêm giao dịch"; "Chọn phương pháp ngân sách" ("Chia thu nhập theo cách hợp với bạn.") leads to the budget; "Kết nối AI" ("Nhập nhanh bằng câu tự nhiên.") leads to the AI providers.

## Consequences

- The overview makes two more reads: the getting-started answer and the AI providers, which the providers screen shares.
- A workspace whose last transaction is deleted, or whose last wallet is archived, shows the card again.
- **Tests:** `apps/api/test/integration/getting-started.int-spec.ts`, the route sweep of `workspaces.int-spec.ts`, `packages/shared/src/schemas/overview.spec.ts`, the getting-started cases of `apps/web/src/overview/overview-page.spec.tsx`, and `apps/e2e/tests/getting-started.spec.ts`.

## Alternatives

- Inferring the transaction step on the client from the cash flow and the balances: wrong for transfers, for rows older than a year, and costly.
- A field on `/overview`: its fixtures reach outside the run, and [ADR-039](ADR-039-overview.md) keeps that read small.
- The server answering all four steps: it would repeat reads the client already keeps fresh.
- A stricter done (no adjustments, an active plan only) or a looser one (archived wallets, profiles that are off).
- A placeholder and an error block for the card; a place in the main or the side column; a horizontal stepper on `primary-soft`.
