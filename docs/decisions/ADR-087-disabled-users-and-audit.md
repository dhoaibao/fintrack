# ADR-087: A disabled user gets no email, and admin actions are logged

- Status: Accepted
- Date: 2026-12-10
- Supersedes: in [ADR-038](ADR-038-notifications.md), that every verified member can be sent a notification email

## Context

An admin can disable an account ([admin portal spec](../specs/admin-portal.md)). The hourly planning run acts for users: it creates recurring transactions and goal contributions, closes budget periods, and sends email. On 2026-12-10 the user chose to stop the email and keep the rest running.

## Decision

- Disabling signs the user out everywhere and blocks every sign-in method. It deletes nothing.
- A disabled user gets no email at all (the user's choice on 2026-12-10). The auth module leaves them out of the addresses it gives for notifications, and sends them no password-reset or verification email. Their notification rows are still written.
- The skip happens in the send, so the forgot-password and resend-verification answers stay the same as for an address with no account.
- A disabled account gets no new Google link: the account hook refuses it.
- The plugin's `role`, `banned`, `banReason`, and `banExpires` appear in a user's own auth responses. Re-enabling clears the reason, so the user never receives it, and nothing writes `ban_expires`, so the plugin never lifts a ban by itself.
- Recurring transactions, goal contributions, and period closes keep running for their workspaces.
- The reason for disabling is optional, at most 200 characters, and only admins see it.
- A new `audit_logs` table, owned by an `audit` module, records `admin.grant`, `admin.revoke`, `user.disable`, `user.enable`, and `user.sign_out_all`: actor, action, target, and time. A command-line grant has no actor. A refused or no-op request writes nothing.
- The user ids in `audit_logs` have no foreign key, so a row outlives its user.

### Rejected

- **Pausing the jobs of a disabled user:** it crosses the module boundaries and the due-work queries of [ADR-034](ADR-034-recurring-rules-backend.md), and re-enabling would leave gaps or a burst of catch-up.
- **Log lines instead of a table:** they cannot be queried and are not kept with the data.

## Consequences

- Signing in during the instant in which an account is disabled can leave one session behind, because the sign-in read the account before the change. Signing the user out everywhere ends it.
- Disabling and signing out delete the sessions, so the last-active time of such an account is empty until it signs in again.
- A re-enabled user finds their records as if the jobs had never stopped.
- A disabled user's data keeps growing from their recurring rules.
- The account deletion of phase 4 has to decide what happens to audit rows.
