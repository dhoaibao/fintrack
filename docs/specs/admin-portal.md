Status: approved

# Admin portal, version 1: user management

## Goal

The person who runs a FinTrack instance gets a separate admin app to see who has an account and to control whether each account can sign in. An admin never sees anyone's financial data. It ships safely to a production database that already has users.

## Decisions

| Topic | Decision |
| --- | --- |
| Actions | List, search, view, disable, re-enable, sign out all devices, grant admin, revoke admin |
| Who is admin | A `users.role` column. A command creates the first admin; admins grant and revoke in the portal |
| Where it lives | A separate app, `apps/admin`, on its own subdomain (`admin.<DOMAIN>`) |
| Sign-in | Email and password only |
| Edge protection | Cloudflare Access in front of the admin host, which is reached only through a Cloudflare Tunnel that checks the Access login ([ADR-088](../decisions/ADR-088-admin-tunnel.md)) |
| Disabled users | No FinTrack email. Their background jobs keep running |
| Packaging | Own image; compose services `admin` and `cloudflared` under the `admin` profile, off until Cloudflare and the server are prepared |
| API | Own `/api/admin/*` routes. The Better Auth admin plugin supplies columns and sign-in blocking only |
| Audit | Every admin action is recorded in `audit_logs` |

## Requirements

### Data

- `users` gains `role` (`user` or `admin`, default `user`), `banned`, `ban_reason` (at most 200 characters), and `ban_expires`. `sessions` gains `impersonated_by`, required by the plugin and never written.
- `audit_logs` holds `id`, `actor_user_id` (null for the command line), `action`, `target_user_id`, and `created_at`. The user ids have no foreign key, so a row outlives its user. `action` is `admin.grant`, `admin.revoke`, `user.disable`, `user.enable`, or `user.sign_out_all`.
- Migrations only add. They rewrite no existing value.

### Privacy

- A user item holds only: name, email, verified or not, sign-in methods, created time, last-active time, number of workspaces, role, disabled state, and disable reason.
- Last-active time comes from `sessions.updated_at` and is accurate to about a day.
- No admin route returns a workspace name, wallet, amount, transaction, AI key, or AI input. The admin module reads no business table. Logs carry ids only.
- These queries are not scoped by `workspace_id`. The ADR for this spec records that exception.

### API

- `GET /api/admin/users?query=&filter=&cursor=`: newest accounts first, paginated.
- `GET /api/admin/users/:userId`
- `POST /api/admin/users/:userId/disable`, `enable`, `sign-out-all`, `grant-admin`, `revoke-admin`
- Errors follow [ADR-008](../decisions/ADR-008-api-error-contract.md): `SELF_ACTION`, `TARGET_IS_ADMIN`, `NOT_VERIFIED`, `TARGET_DISABLED`, `LAST_ADMIN`, each with status 409.

### Access rules

- The guard reads role, disabled state, and email verification from the database on every request. It uses no `@OptionalAuth`, `@AllowAnonymous`, or package role decorator (see [Better Auth with NestJS](../references/better-auth-nestjs.md#implications-for-this-repo)).
- All of the plugin's `/admin/*` HTTP paths are disabled.
- A POST needs `Origin` equal to `ADMIN_ORIGIN`. A request with a `Sec-Fetch-Site` header other than `same-origin` is refused. The two hosts are the same site, so the cookie alone does not stop a request from the main app.
- With `ADMIN_ORIGIN` unset, the admin routes serve nothing.

### Action rules

- Disable signs the user out everywhere and blocks every sign-in method. It keeps all their data.
- An admin cannot disable or revoke themself, or disable another admin. Revoke their admin rights first.
- Only a verified, enabled account can become admin. Granting an existing admin changes nothing.
- Sign out all devices works on any other user, including another admin.
- A disabled user gets no FinTrack email at all: no notification, password-reset, or verification email. The forgot-password and resend-verification answers stay the same as for an address with no account.
- A disabled account gets no new Google link.
- The plugin's fields appear in a user's own sign-in and session responses. Re-enable clears the reason, so a user never receives it.
- Disable, enable, grant, and revoke each run in one transaction under one advisory lock, which re-checks the actor and the target. At least one admin always remains.
- Each successful change writes one audit row. A refused or no-op request writes none.
- First admin: `node dist/auth/grant-admin.js <email>` in the `api` image, with the same target rules.
- Signing up with an existing email must answer the same way as with a new one. The plugin's extra user fields need `customSyntheticUser` for this.

### Serving and sign-in

- The `admin` container proxies only email sign-in, sign-out, get-session, and `/api/admin/` to `api`; other `/api/` paths return 404. The `web` container returns 404 for `/api/admin/`.
- The `admin` container publishes no port. Only `cloudflared` leads to it from outside ([ADR-088](../decisions/ADR-088-admin-tunnel.md)).
- The session cookie is host-only, so the admin app has its own sign-in.
- `ADMIN_ORIGIN` joins the trusted origins. `BETTER_AUTH_URL` does not change. From the admin origin, the auth routes serve email sign-in, sign-out, and get-session only, and no mailed link may lead to it.
- In development and e2e, the admin app uses `127.0.0.1` (ports 5174 and 5274), so its cookie stays apart from the main app on `localhost`.
- The UI reuses `packages/ui` and `packages/shared`. The small pieces it needs from `apps/web` (auth client, fetch wrapper, theme choice, fonts, session guard) are copied, so `apps/web` changes only where this spec says.

### UI copy

Product copy is Vietnamese. Approving this spec approves these strings.

Since [ADR-090](../decisions/ADR-090-multi-language.md) these strings are the Vietnamese half of the admin app's dictionaries, which also hold the English.

| Place | Copy |
| --- | --- |
| App name | FinTrack Quản trị |
| Sign-in | Đăng nhập quản trị; Email; Mật khẩu; Đăng nhập |
| Sign-in note | Trang quản trị chỉ hỗ trợ đăng nhập bằng email và mật khẩu. Nếu bạn chỉ dùng Google, hãy đặt mật khẩu qua mục "Quên mật khẩu" trong ứng dụng FinTrack. |
| Not an admin | Tài khoản này không có quyền quản trị.; Đăng xuất |
| Navigation | Người dùng; Đăng xuất |
| Search and filters | Tìm theo tên hoặc email; Tất cả; Quản trị viên; Đã vô hiệu hóa; Chưa xác thực |
| Empty list | Không tìm thấy người dùng nào. |
| Detail title | Thông tin người dùng |
| Fields | Tên; Email; Đăng nhập bằng; Ngày tạo; Hoạt động gần nhất; Số không gian; Vai trò; Trạng thái; Lý do vô hiệu hóa |
| Values | Mật khẩu; Google; Quản trị viên; Người dùng; Đang hoạt động; Đã vô hiệu hóa; Chưa xác thực email |
| Dialog cancel | Hủy (the confirm button repeats the action name) |
| Disable | Vô hiệu hóa. "Vô hiệu hóa tài khoản này?" Người dùng sẽ bị đăng xuất khỏi mọi thiết bị và không thể đăng nhập cho đến khi được kích hoạt lại. Dữ liệu của họ được giữ nguyên. Field: Lý do (chỉ quản trị viên thấy) |
| Re-enable | Kích hoạt lại. "Kích hoạt lại tài khoản này?" Người dùng có thể đăng nhập lại. |
| Sign out all | Đăng xuất mọi thiết bị. "Đăng xuất mọi thiết bị?" Người dùng sẽ phải đăng nhập lại trên mọi thiết bị. |
| Grant | Cấp quyền quản trị. "Cấp quyền quản trị?" Người này sẽ xem được danh sách người dùng, có thể vô hiệu hóa tài khoản và cấp hoặc thu hồi quyền quản trị. |
| Revoke | Thu hồi quyền quản trị. "Thu hồi quyền quản trị?" Người này sẽ không vào được trang quản trị nữa. |
| Success toasts | Đã vô hiệu hóa tài khoản.; Đã kích hoạt lại tài khoản.; Đã đăng xuất mọi thiết bị.; Đã cấp quyền quản trị.; Đã thu hồi quyền quản trị. |
| `SELF_ACTION` | Bạn không thể thực hiện thao tác này với chính tài khoản của mình. |
| `TARGET_IS_ADMIN` | Hãy thu hồi quyền quản trị trước khi vô hiệu hóa tài khoản này. |
| `LAST_ADMIN` | Cần giữ lại ít nhất một quản trị viên. |
| `NOT_VERIFIED`, `TARGET_DISABLED` | Chỉ cấp quyền cho tài khoản đã xác thực email và đang hoạt động. |
| Other errors | Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại. |
| Main app, disabled account | Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên. |

The reason is never shown to the disabled user. A Google sign-in by a disabled user shows the existing Google failure message.

## Delivery

Each slice is one commit, is safe to deploy alone, and gets an independent review.

| Slice | Content | Criteria |
| --- | --- | --- |
| 0 | ADR for admin access and topology; ADR for disabled users and audit; `architecture.md`; `DESIGN.md` screen S11; runbooks | `pnpm format:check` |
| 1 | Columns, migration, plugin, `ADMIN_ORIGIN`, email filter, disabled message in the main app | AC-7, AC-8, AC-9, AC-14, AC-15 |
| 2 | Admin API, guard, audit, first-admin command | AC-1 to AC-6, AC-10 |
| 3 | `apps/admin` screens and e2e | AC-11 |
| 4 | Image, compose profile with the tunnel, publish workflow, smoke test, server instructions | AC-12 |
| 5 | Server setup by the operator | AC-13 |

Slice 1 stops for a decision if any of these does not hold in the installed Better Auth. All four were read in the source of 1.7.28 on 2026-12-10, and slice 1 tests them:

- Setting `banned` blocks password sign-in, Google sign-in, and new sessions.
- `disabledPaths` blocks the plugin's admin routes.
- The session cookie set through the admin origin is host-only.
- Password reset gives a Google-only account a password sign-in.

### Operator steps (slice 5)

1. In Cloudflare Zero Trust, add an Access application for the admin host that allows only the admins' email addresses.
2. Create a tunnel, and give it the admin host name, leading to `http://admin:8080` with Protect with Access on.
3. Add `ADMIN_ORIGIN`, `CLOUDFLARE_TUNNEL_TOKEN`, and `COMPOSE_PROFILES=admin` to the `ENV_FILE` secret.
4. Deploy, then check that the `-admin` image package is private.
5. Run the first-admin command.
6. Check from outside that the server's own address does not serve the admin host.

Switch the `admin` profile off before rolling back to a release older than the admin app, because that release has no admin image.

## Acceptance criteria

Integration tests: `DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack pnpm test:integration`, with the dev compose database up.

- **AC-1** (integration): WHEN a request to `/api/admin/*` is anonymous or from a non-admin THEN it gets 401 or 403 and nothing changes; WHEN `ADMIN_ORIGIN` is unset THEN no admin data is served.
- **AC-2** (integration): WHEN an admin lists or reads users THEN each item has exactly the fields under Privacy.
- **AC-3** (integration): WHEN an admin disables a user THEN their sessions are revoked, password and Google sign-in are refused, and their data is unchanged; WHEN re-enabled THEN sign-in works.
- **AC-4** (integration): WHEN a request breaks an action rule THEN it is refused with its error code and nothing changes.
- **AC-5** (integration): WHEN two admins revoke each other at the same moment THEN exactly one succeeds and one admin remains.
- **AC-6** (integration): WHEN a change succeeds THEN exactly one audit row records actor, action, and target; a command-line grant has a null actor; a refused request writes none.
- **AC-7** (integration): WHEN a user is disabled THEN they get no notification email, and their recurring and goal jobs still run.
- **AC-8** (integration): WHEN someone signs up with an existing email THEN the status and response shape match those for a new email.
- **AC-9** (integration): WHEN the migrations run on existing users THEN each has role `user`, is not disabled, and no other value changes.
- **AC-10** (integration): WHEN an admin POST has a missing or foreign `Origin`, or a request has a `Sec-Fetch-Site` other than `same-origin`, THEN it gets 403.
- **AC-11** (`pnpm test`, `pnpm test:e2e`): WHEN a non-admin signs in to the admin app THEN they see the not-admin screen; WHEN an admin signs in THEN the list and every action dialog work; being signed in to the main app does not sign in to the admin app.
- **AC-12** (`bash infra/smoke-test.sh`): WHEN the profile is on THEN the admin image builds, publishes no port, and the 404 rules above hold; WHEN it is off THEN the services are as before.
- **AC-13** (user-confirmed): WHEN the operator follows the runbooks THEN an admin passes Cloudflare Access and signs in on the admin host, and a request sent to the server's own address does not reach the admin app.
- **AC-14** (`pnpm test`): WHEN a disabled user signs in on the main app with a password THEN the disabled message is shown.
- **AC-15** (integration): WHEN a password reset or a new verification email is asked for a disabled account THEN no email is sent, and the status and body match those for an address with no account.

## Out of scope

- Deleting users (phase 4 owns account deletion).
- Impersonation, and viewing or exporting any workspace or financial data.
- Creating users, editing user fields, and sending verification or reset emails for a user.
- Managing workspaces.
- Google sign-in on the admin app, and an admin link in the main app.
- Moving the code copied from `apps/web` into shared packages.
