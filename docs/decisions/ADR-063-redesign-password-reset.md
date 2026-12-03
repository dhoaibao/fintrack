# ADR-063: Forgot password, new password, and the email lock

- Status: Accepted
- Date: 2026-12-04
- Supersedes: in [ADR-056](ADR-056-redesign-auth.md#drawn-and-not-built), that "Quên mật khẩu?" and the forgot and new password screens are not built; in [ADR-055](ADR-055-redesign-notifications.md), that the resend on the note of an unverified address and the lock of the email switch are left out

## Context

Run 3 of the [backend parts of the redesign](../specs/ui-redesign-backend.md) builds items 6 and 11: a password reset by mail, and the email lock of notification settings. It is an automatic run of the [program record](../specs/ui-redesign-backend-runs.md): each choice below is the one the plan recommended, or one taken while building.

## Decision

### The reset

- Better Auth 1.7.28 does it: `/request-password-reset`, the mailed `/reset-password/:token`, and `POST /reset-password`. No migration.
- The link lives 30 minutes and works once. A reset ends every session of the account and leaves `email_verified` as it was, so an unverified account still cannot sign in.
- The send is not awaited, so the answer does not wait for the mail, which would tell a known address from an unknown one; the library still writes one row more for a known one. A failed send is logged without its message, which could quote the link; the person who asked is not told.
- 3 requests a minute from one client address, set in the code although it equals the library's default.
- The adapter runs no transaction. The token is claimed atomically, then the sessions end and the password is written; a failure between them spends the link and changes no password that was not asked for.

### The screens

- `/forgot-password` and `/reset-password` are public routes outside the shell, a departure from the rule of the spec that a new route sits behind the workspace guard: who forgot the password has no session. Their API calls are Better Auth's own and read no workspace.
- "Quên mật khẩu?" stands on its own line under the password field of sign-in.
- `/forgot-password` shows its sent state in place. A signed-in user is sent to the overview.
- The sent state says "Nếu {email} có tài khoản FinTrack", where the board says "Đã gửi tới {email}": the answer names no account. "Gửi lại sau {n} giây" counts 45 seconds down, then "Gửi lại liên kết".
- `/reset-password` works with or without a session. Its line says that every session ends, where the board says the other ones. The hint is "Ít nhất 8 ký tự."; the eye and the hint about capitals and digits stay out.
- After the reset the screen says so and leads to sign-in, and the session is read again.
- An unusable link takes the error look of `/verify-email`, with "Gửi liên kết mới".

### The email lock

- While the address is unverified, each email switch shows off, is disabled, and says "Cần xác thực email". The stored choice is kept: the lock writes nothing, and a change of the in-app switch sends the email choice as stored.
- The note gains "Xác thực để bật thông báo qua email." and "Gửi lại email xác thực", with a toast for its result and no countdown.
- The API is unchanged. Sign-in already asks for a verified address, so the lock is a safeguard.

## Consequences

- An address whose mail fails gets no word of it; the user asks again.
- The browser tests reach an unverified signed-in user through a route of the e2e API alone.
