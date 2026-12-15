# Default names: the two runs that are left

Status: draft

A note for later, written on 2026-12-15 at commit `fd7316e`. It records the two runs that follow [default-category-language](default-category-language.md), whose run is committed. It approves nothing: each run still needs its own plan approved, and its own spec replaces the sketch of its section below.

## Goal

Finish what began with the default category names: the user can edit and delete a workspace (run 2), and every name that the system writes for a user follows the reader's language (run 3, extending [ADR-097](../decisions/ADR-097-default-category-language.md)).

## Where it stands

- Run 1 (`default-category-language`) is committed on `main` as `4cb08bc` and `fd7316e`. It added `categories.default_key` (migrations 0029 and 0030) and the reader's language in the category list, the overview insights, and the budget.
- The user chose on 2026-12-15 to build the rest as three runs, one after another, each reviewed and committed only when the user asks.
- Nothing of runs 2 and 3 is built.

| Run | Slug | What | State |
| --- | --- | --- | --- |
| 1 | `default-category-language` | Default category names in the reader's language | Done |
| 2 | `workspace-rename-delete` | Rename and soft delete of a workspace | Not started |
| 3 | `system-names` | Cash wallet, personal workspace, and emergency fund in the reader's language | Not started |

## Run 2: `workspace-rename-delete`

**Today:** a workspace can be created and read, never edited or deleted. `WorkspaceController` has a list, a create, and a read of one; [ADR-082](../decisions/ADR-082-redesign-workspaces.md) records "there is no rename, delete, invitation, member right, or leaving".

**The user's decisions:**

- Delete is a soft delete: a new `workspaces.deleted_at`. No restore and no purge; the data stays where it is.
- The owner may rename any workspace, the personal one included. Deleting the personal workspace is refused with 409.
- A deleted workspace frees a slot of the limit of 5 owned workspaces ([ADR-012](../decisions/ADR-012-workspace-routing.md)).
- The screens: an item "Sửa không gian này" in the workspace switcher and on the Account page, a form to rename, and a confirm dialog to delete. Copy in both languages.

**What the run has to cover (from the planner's reading of the code, to be checked again):**

- `PATCH` and `DELETE` on `/workspaces/:id`, for the owner only.
- Every read that decides membership or counts workspaces must leave a deleted one out: `isMember`, `isOwner`, `listForUser`, `getForMember`, the owner count of the limit, and the admin count of memberships (`countMembershipsOf`).
- The background jobs must skip a deleted workspace: the finder of due work in `PlanningRunService.findWorkspaces` takes a list of live workspace ids. That changes a constructor, which seven integration-test sites build by hand.
- A migration after `0030` (expected `0031`) for `deleted_at`, written with `db:generate` and never by hand.
- A new ADR (expected ADR-098) that supersedes the sentence of ADR-082 above, and a spec `workspace-rename-delete.md` with `AC-n` criteria.

## Run 3: `system-names`

**Today:** three names that the system writes are stored in the language of the sign-up and shown as stored: the cash wallet (`Tiền mặt` or `Cash`), the personal workspace (`Cá nhân` or `Personal`), and the emergency fund (`Quỹ khẩn cấp` or `Emergency fund`). They are in `SYSTEM_NAMES` in `packages/shared/src/default-names.ts`.

**The user's decisions:**

- Same rule as run 1: the reader's own language decides. This extends [ADR-097](../decisions/ADR-097-default-category-language.md) and [default-category-language](default-category-language.md); there is no new ADR.
- The wallet and the workspace get a nullable `default_key` column each, with a CHECK against the known keys, and a custom backfill migration. A wallet is keyed only when its `created_at` equals its workspace's, as run 1 did for categories.
- The names are resolved on the server, where a wallet and a workspace are turned into their wire shape (`toWallet`, and the workspace summary columns).
- A rename clears the key only when the name that is sent differs from the name that was shown, so saving a form that changed nothing keeps the key.
- The emergency fund is resolved in the API (`toGoal`) with no migration: its `kind` of `emergency` is the key.
- The leftover transfer title and the installment fee title stay as stored, because they are ledger text that the user can edit.

**What the run has to cover:**

- Two migrations after run 2's (expected `0032` and `0033`): the generated one for the columns, then the custom backfill.
- `apps/api/test/integration/english-account.int-spec.ts` asserts `['Tiền mặt']` at two places. The one for a Vietnamese reader (about line 166) stays. The one for an account that switched to English (about line 310) changes to `['Cash']`.
- `bash infra/smoke-test.sh` as well as the usual checks, because the production images run the migrations.
- Both languages in the typed dictionaries wherever a screen shows one of these names.

## Open points for each run's own clarify

- Run 2: whether a deleted workspace still shows to its members anywhere (the plan says no), and what a device does that remembers a workspace that was then deleted.
- Run 3: whether a goal rename is possible today, and what it does to the emergency fund's shown name.
- Both: the spec of each run records its `AC-n` criteria and evidence; this note holds none.

## Out of scope of both

- Restoring or purging a deleted workspace.
- Members, invitations, and roles ([ADR-012](../decisions/ADR-012-workspace-routing.md)).
- Renaming category rows, which no route does yet.
- Changing the stored name of any row for a language switch: the stored name stays what the row was written with.
