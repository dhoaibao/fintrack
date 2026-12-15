# ADR-012: Workspace routing and membership guard

- Status: Accepted
- Date: 2026-11-28
- Supersedes: —

## Context

Business data belongs to a workspace ([ADR-002](ADR-002-money-and-tenancy.md)), so a request for it has to name a workspace, and the API has to check that the caller may use it. On 2026-11-26 the workspace was chosen to be part of the path, behind a membership guard, with `GET /api/workspaces` to discover it. Phase 1 built this without an ADR. This ADR records it as built and changes no code.

## Decision

### Routes

All routes are under the global `api` prefix (`GLOBAL_PREFIX` in `apps/api/src/bootstrap.ts`).

| Route under `/api` | Methods | Access |
| --- | --- | --- |
| `/workspaces` | GET | Session |
| `/workspaces` | POST | Session ([ADR-082](ADR-082-redesign-workspaces.md)) |
| `/workspaces/:workspaceId` | GET | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/wallets` | GET, POST | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/categories` | GET | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/transactions` | GET, POST | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/transactions/:transactionId` | GET, PUT, DELETE | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/transactions/:transactionId/undo` | POST | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/overview` | GET | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/overview/getting-started` | GET | Session and `WorkspaceGuard` ([ADR-083](ADR-083-redesign-getting-started.md)) |
| `/workspaces/:workspaceId/quick-add/parses` | POST | Session and `WorkspaceGuard`, then 30 requests per user per minute (`QuickAddRateLimitGuard`) |
| `/workspaces/:workspaceId/quick-add/parses/:parseId/save` | POST | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/quick-add/parses/:parseId/undo` | POST | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/ai-providers` | GET, POST | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/ai-providers/order` | PUT | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/ai-providers/:providerId` | PUT, DELETE | Session and `WorkspaceGuard` |
| `/workspaces/:workspaceId/ai-providers/test` | POST | Session and `WorkspaceGuard`, then the limit of quick-add parses |
| `/workspaces/:workspaceId/ai-providers/:providerId/test` | POST | Session and `WorkspaceGuard`, then the limit of quick-add parses |

- **Discovery:** `GET /api/workspaces` returns `{ workspaces }`: the workspaces the caller is a member of, each with the caller's `role`, oldest workspace first (`WorkspaceService.listForUser`). If there are none, it first creates the personal workspace (`WorkspaceService.listForUserWithEnsure`), which also covers a failed sign-up hook ([ADR-009](ADR-009-transactional-email-brevo.md)). Each summary carries `personal` ([ADR-082](ADR-082-redesign-workspaces.md)).
- **Create:** `POST /api/workspaces` creates a workspace owned by the caller and answers 201 with its summary; it names no workspace, so no guard applies ([ADR-082](ADR-082-redesign-workspaces.md)).
- **Guard:** the wallet, category, transaction, overview, quick-add, and AI provider controllers put `@UseGuards(WorkspaceGuard)` on the class. `WorkspaceController` puts it on `getOne` only. The guard takes the user from the session and `workspaceId` from the path, and asks `WorkspaceAccessService.isMember`.
- **Web client:** `apps/web/src/lib/api.ts` calls `GET /api/workspaces` and builds the routes below `/api/workspaces/:workspaceId/`.

### Error outcomes

Bodies follow [ADR-008](ADR-008-api-error-contract.md).

The checks on a matched route run in this order, and the first failure answers: the session, `WorkspaceGuard`, on the quick-add parse and connection test routes the rate limit, the schemas of the query and body (the global validation pipe in `ErrorsModule`; 400 `VALIDATION_FAILED`), then the service. So a transaction id or a reference is only looked at once the request passes its schema: for example, a `PUT` with an invalid body gets 400 whatever the transaction id. `PUT` looks up the transaction before the references, so a bad transaction id gets 404 even with a bad reference. That guards run before pipes comes from the NestJS request lifecycle; the tests listed below do not check what a non-member with an invalid body gets. A body that is not valid JSON is expected to be refused earlier, while it is parsed (inference, not tested here). A change of an AI provider looks up the profile first, then checks the `base_url`, then whether the change needs a key, then the master key; a new provider checks the `base_url`, then the master key, then the limit. A test of unsaved settings checks the `base_url`, then the master key; a test of a saved profile looks up the profile, then checks the master key. What happens after that, a stored key that cannot be read or an address that is refused included, answers 200 with an `outcome` ([ADR-019](ADR-019-ai-provider-calls.md)).

| Case | Status and `code` |
| --- | --- |
| No session | 401 `UNAUTHORIZED` |
| A workspace id that is missing, malformed, unknown, or of a workspace the caller is not a member of. This is the guard's answer: no route above with `:workspaceId` matches a path without an id | 403 `FORBIDDEN`, the same for all, so the answer does not show whether a workspace exists |
| A transaction id in the path that is malformed, unknown, or of another workspace. A deleted transaction gets the same on GET, PUT, and DELETE | 404 `NOT_FOUND` |
| A `walletId`, `toWalletId`, or `categoryId` in a transaction body that is unknown or of another workspace | 400 `VALIDATION_FAILED`, with a `details` path that names the field (`TransactionService.validateReferences`). In a quick-add save, the path starts with `items` and the item's position in the request |
| A quick-add parse id in the path that is malformed, unknown, or of another workspace | 404 `NOT_FOUND` |
| A quick-add save of a parse that was already saved, also one that was undone since | 409 `CONFLICT` |
| The transaction undo route for a transaction of a quick-add parse that was undone, also one that was deleted on its own before | 409 `CONFLICT`, and nothing is restored |
| A user's quick-add parse or connection test request after 30 of them in the last 60 seconds. Requests that fail validation count; refused ones do not. The counts are kept in the memory of the API process | 429 `RATE_LIMITED` |
| An AI provider id in the path that is malformed, unknown, or of another workspace | 404 `NOT_FOUND` |
| A sixth AI provider in a workspace | 409 `CONFLICT` |
| A workspace name that is missing, blank, or longer than 100 characters, or another field in the create | 400 `VALIDATION_FAILED` |
| A create by a user who owns 5 workspaces, the personal one included | 409 `CONFLICT`, and nothing is created |
| A new provider, a change that sends a key, or a connection test, on a server without a valid master key ([ADR-016](ADR-016-ai-master-key-and-internal-providers.md)) | 409 `AI_KEYS_UNAVAILABLE`, and nothing is stored |
| A quick-add parse that no provider of the workspace gave a result for ([ADR-096](ADR-096-quick-add-model-only.md)) | 409 `AI_NO_RESULT`, and nothing is stored |
| A new order of providers that does not name every provider of the workspace exactly once, also with another workspace's id | 400 `VALIDATION_FAILED`, with a `details` path of `ids` |

A quick-add undo answers 204 whenever the parse exists in the workspace. It changes nothing when the parse was not saved or is already undone.

For a request without a session, the 401 is expected to come from the global auth guard of `@thallesp/nestjs-better-auth`: `AuthModule` does not turn it off, and `HealthController` opts out with `@AllowAnonymous()`. That the library registers this guard by default is an inference; its source was not read. `WorkspaceGuard` also answers 401 when it finds no user id.

### Tests

- `apps/api/test/workspace.e2e-spec.ts`: requests without a session get 401 on the routes above, with no database.
- `apps/api/test/integration/workspace-bootstrap.int-spec.ts`: a member can read the workspace; foreign, unknown, and malformed ids get 403; a missing personal workspace is created on `GET /api/workspaces`.
- `apps/api/test/integration/transaction-isolation.int-spec.ts`: another user gets 403 under `/api/workspaces/:workspaceId/` for wallets, categories, transactions, and overview, and 404 when using the first user's transaction id under their own workspace (GET, PUT, DELETE, undo). The same for the quick-add routes: 403, 404 for the first user's parse id (save, undo), and 400 for the first user's wallet or category in a save.
- `apps/api/test/integration/ai-providers.int-spec.ts`: the 400, 404, and 409 outcomes of the AI provider routes, their order and limit under concurrent requests, that no answer, log line, or query holds a key or a provider's answer, and the connection test with its refusals, against servers on the test machine. `transaction-isolation.int-spec.ts` also covers these routes for another user.
- `apps/api/test/integration/workspaces.int-spec.ts`: the create, its 400 and 409 under parallel requests, and 403 to a non-member on every registered route under `/workspaces/:workspaceId`.
- `apps/api/test/integration/getting-started.int-spec.ts`: the getting-started answer of a workspace, and 403 to a non-member.
- `apps/api/test/integration/bookkeeping.int-spec.ts`: unknown and foreign wallet and category references get 400.
- `apps/api/test/integration/quick-add.int-spec.ts`: the 404, 409, and 429 of the quick-add routes, the undo outcomes, and the 409 of the transaction undo route.

## Consequences

- `WorkspaceGuard` is not global. A new controller or route under `/workspaces/:workspaceId` has to apply it; without it, a signed-in non-member is not stopped by a membership check.
- The guard checks membership only. It does not scope queries: each service filters by `workspace_id` itself ([ADR-013](ADR-013-workspace-isolation-rls.md)).
- Each guarded request makes one extra membership query.

Known gaps, recorded here without a code change:

- The guard sets `request.workspaceId`, but nothing in `apps/api/src` reads it. Controllers take the id from the path parameter.
- **Roles are not enforced.** `workspace_members.role` allows `owner` and `member` (`workspaceRoles`), and the workspace routes return it, but no code limits what a role may do: any member can use every route above, including the writes. Today the only code that adds a member is the personal workspace bootstrap and the create of [ADR-082](ADR-082-redesign-workspaces.md), each of which adds an `owner`. What each role may do has to be decided before another member can be added.
- `GET /api/workspaces/:workspaceId` checks membership twice: in the guard, and again in the query of `WorkspaceService.getForMember`, which also answers 403 when it finds no membership. This is harmless.
- The automatic `workspace_id` scoping that [ADR-002](ADR-002-money-and-tenancy.md) describes is not built. See [ADR-013](ADR-013-workspace-isolation-rls.md).
