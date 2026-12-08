# ADR-082: Create and switch workspaces

- Status: Accepted
- Date: 2026-12-08
- Supersedes: in [ADR-047](ADR-047-redesign-app-shell.md), the workspace box as a label without a chevron. Departs from the rule of [the backend spec](../specs/ui-redesign-backend.md#rules-for-every-run) that a new route sits behind the workspace guard.

## Context

Item 9 of the [backend spec](../specs/ui-redesign-backend.md#9-create-and-switch-workspaces) lets a user create workspaces, at most 5 owned with the personal one, and switch between them, with the choice kept on the device. Run 9 of the [program record](../specs/ui-redesign-backend-runs.md) builds it. The repository has no board for the switcher: `docs/DESIGN.md` drew the workspace box as a label. On 2026-12-08 the user chose the placement, the reset, and what follows a create, and took the recommendations of b-planner for the rest.

## Decision

### The API

- `POST /api/workspaces` takes `{ name }`, strict, trimmed, in NFC, of 1 to 100 characters (`createWorkspaceInputSchema` in `packages/shared`), and answers 201 with the summary of the new workspace. A bad body gets 400 `VALIDATION_FAILED`.
- The route names no workspace, so `WorkspaceGuard` has nothing to check: the session alone decides, as for `GET /api/workspaces`. A request without one gets the 401 of the global auth guard. This is the departure from the spec's rule.
- A new workspace starts as the personal one does: `personal_user_id` null, the creator its only member as `owner`, the default wallet and categories, `VND`, `Asia/Ho_Chi_Minh`, and month start day 1.
- **The limit.** The create first makes sure the personal workspace exists, so it is counted. Then, in the transaction of the new workspace, it takes `pg_advisory_xact_lock` on `workspaces:{userId}`, counts the caller's `owner` rows in `workspace_members`, and at `MAX_OWNED_WORKSPACES` (5) answers 409 `CONFLICT` and writes nothing. Parallel creates take turns, so none passes the limit. No trigger or column holds the rule: the spec allows no migration beyond added columns.
- Every summary, from the list, one workspace, and the create, gains `personal`: true only on the caller's own personal workspace. The web schema reads it as optional.
- Names may repeat.

### The web

- **The choice** is kept per user under `fintrack:workspace:{userId}`, and in the memory of the tab, which wins, so blocked storage still switches. A choice that the user's list lacks, an empty one, or unreadable storage gives the personal workspace; a list without `personal` gives its first. Other tabs follow only after a reload.
- **The switcher.** From 1280px the workspace box is a button with `ChevronsUpDown` that opens a menu: the workspaces with a `Check` on the current one, which a screen reader hears as "(đang dùng)", then "Tạo không gian mới" over a line. At 5 owned that item reads "Đã có tối đa 5 không gian" and is off. The account menu lists the same items first, so the rail and a phone, which reach it from the overview header, can switch too.
- **The form** "Tạo không gian mới" is a `FormOverlay` with one field, "Tên không gian". It refuses an empty or longer name before sending, shows a 409 under the field, and on success closes, switches, and says "Đã tạo và chuyển sang {name}".
- **The reset.** `AppShell` keys a `ToastProvider` of its own, `AddTransactionProvider`, and the content of the shell by the switch count of the tab. A switch therefore remounts the screen, its open forms, quick add, the command palette, the notification list, the budget page, and toasts with an undo, which would write to the former workspace. The first read of the list counts no switch, so it closes nothing. The form of a new workspace stands outside, with the toast stack of the session, so it can report after the switch it causes.
- **The place.** A route keeps its name. A goal or a debt goes to its list, and the `tx` and `provider` values of the search are dropped; nothing of the shell shows until the place is one of the new workspace.

## Consequences

- A write of the former workspace still under way ends after the switch. Its toast is not shown, and only the caches of the former workspace learn of it, as every query key holds the user and the workspace.
- A switch drops unsaved input, as the spec asks.
- The count of the limit reads `workspace_members` by user, inside the transaction of the new workspace. Row-level security ([ADR-013](ADR-013-workspace-isolation-rls.md)) would have to let it read by user.
- There is no rename, delete, invitation, member right, or leaving; roles stay unenforced ([ADR-012](ADR-012-workspace-routing.md)).
- **Tests:** `apps/api/test/integration/workspaces.int-spec.ts` (create, limit under parallel creates, names, and every registered route under `/workspaces/:workspaceId` refused to a non-member), `apps/api/test/workspace.e2e-spec.ts` (401), `apps/web/src/lib/workspace-choice.spec.ts`, `apps/web/src/shell/workspace-box.spec.tsx`, and `apps/e2e/tests/workspaces.spec.ts`.

## Alternatives

- A switcher in the sidebar only: a phone could not switch. A tile in the phone header: outside the run's scope.
- A reset hook in each module: more code, and easy to miss one. A reload of the page: a flash, and writes cut off.
- Staying in the current workspace after a create: one more step for the user.
- Other tabs following through storage events: a tab could switch under an open form.
- The oldest workspace as the personal one, with no API change: wrong once invitations exist.
- A database trigger for the limit: a migration beyond added columns. A count without a lock: a race lets a sixth through.
- Names unique per owner: a rule the spec does not set.
