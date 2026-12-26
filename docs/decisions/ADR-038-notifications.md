# ADR-038: Notifications

- Status: Accepted; [ADR-047](ADR-047-redesign-app-shell.md#search-and-the-bell-until-a-screen-draws-them) places the bell anew, and [ADR-055](ADR-055-redesign-notifications.md) rebuilds the list and the settings. [ADR-105](ADR-105-budget-calendar-month.md) alerts for a calendar month, without a draft or a close.
- Date: 2026-11-30
- Supersedes: parts of the [architecture spec](../specs/architecture.md), in how a notification starts: no domain event follows each transaction write.

## Context

Slice 5 of [Phase 3](../specs/phase-3-financial-planning.md) builds requirement 7 (in-app and email notifications, each type switched on or off), the 85% jar alert of requirement 2, the debt reminder of requirement 5, and the full S01 (requirement 6).

On 2026-11-30 the user asked for the rest of phase 3 to be built by recommendation, without further questions. Slice 5 is approved and these decisions are accepted under that instruction. The user did not review them item by item.

The slice is four changes: 5a the notification backend, 5b the notification screens, 5c the figures of the overview, and 5d the screen S01.

## Decision

### What notifies

- **Two types:** `jar_alert` and `debt_due`.
- **Jar alert:** a top-level bucket of the open period of an active plan that has a pace and a limit above 0, with spent × 100 > limit × 85, once for each bucket and period. A jar to set aside, an envelope inside a jar, a draft zero-based plan, and a closed period never alert.
- **Debt reminder:** from 3 days before a debt's next due date through that date, once for each debt and due date, while it owes more than 0 and is not paid for the cycle. The amount due is a card's amount owed, or a loan's minimum capped at what is owed, or what is owed when it has no minimum.
- The amounts are checked with integers only.

### Who and how

- Every member of the workspace gets a row of their own, so that read state and switches are personal.
- For each type a member has an in-app switch and an email switch in each workspace, all on until changed. A member changes only their own. With both off, no row is made for them.
- A row holds the workspace, the user, the type, a key that is unique for the user (the bucket and the period's first day, or the debt and the due date), a payload, when it was made and read, whether it shows in the app, and the state of its email.
- The payload is a copy to display: names, dates, and amounts as totals of up to 30 digits, checked by a shared schema. No money figure is ever read back from it. This is why it is one JSON column, although recurring rules use typed columns ([ADR-034](ADR-034-recurring-rules-backend.md)).

### When

- The checks run in the hourly planning run ([ADR-033](ADR-033-recurring-and-period-job.md)), for each workspace after its periods are closed, so they see that run's transactions. So an alert may come up to an hour after the spending.
- The run's workspaces gain two queries that select workspace ids only, one in each module with background work ([ADR-034](ADR-034-recurring-rules-backend.md#finding-due-work)): the `debt` module's workspaces with a live debt that has a due day, and the `notification` module's workspaces with an email still to send.
- Running twice, or two runs at once, makes no second row: the unique key refuses it.

### Email

- Email goes through the existing sender ([ADR-009](ADR-009-transactional-email-brevo.md)), only to a verified address, in Vietnamese, with every name that a user typed escaped in the HTML part. Its look and its link are in [ADR-070](ADR-070-email-templates.md).
- The worker sends only when `BREVO_API_KEY` and `EMAIL_FROM` are set. Without them it logs one line, makes the in-app rows, and sends nothing. It still starts with `DATABASE_URL` alone, and the API still fails fast without them.
- **A worker with real values sends real email**, also on a development machine.
- A failed email stays to be sent by a later run, 3 attempts in all, and is then marked failed. A row is claimed under a lock that other runs skip. A failed send never fails the run; a failed check does. A crash between the send and the commit can send one email twice, which is accepted.
- No log line holds an address, a name, an amount, or an error message.

### API

- `GET /api/workspaces/:workspaceId/notifications`: the session user's 30 newest in-app rows and the number unread.
- `POST /notifications/read`: marks them all read, and answers the list.
- `GET /notification-settings` and `PUT /notification-settings/:type`.
- Any member, for their own rows and switches only.

### Modules

The `notification` module reads only its two tables. Plans, debts, members, and addresses come through exported services. A small user directory beside the sign-in code reads the address and verified state of given users, without loading Better Auth.

### The screens (5b)

- **The bell** is a round button between "Tìm" and the avatar on a wide screen, and before "Đăng xuất" in the phone header, as the shell and overview artboards draw it. A red dot shows while anything is unread, and its label says how many.
- **The list** is not drawn. It is a dialog on a wide screen and a sheet on a phone ([ADR-007](ADR-007-overlay-components.md)), titled "Thông báo", newest first, up to 30, with "Cài đặt thông báo" at the end. Opening it marks everything read with one request; what was unread stays marked until it closes.
- A row says "Lọ {tên} đã dùng {p}%" with what was spent against the limit and the period, or "{tên} đến hạn {dd/mm}" with what to pay. A jar row opens `/budget`, a debt row the debt.
- **The settings screen** `/settings/notifications` is not drawn. It has "Lọ dùng quá 85%" and "Nhắc hạn trả nợ", each with "Trong ứng dụng" and "Email" switches, and a note while the email address is not verified. A change is sent at once. Because it carries both switches of its type, the screen reads them again on focus; a change made on another device while the screen stays in front can still be overwritten. The settings navigation lists "Thông báo".
- "Nhắc tôi" on the S06 due card opens that screen.
- The bell's list is read again on focus and every 5 minutes.
- Compared in a browser at 1440px and 390px: the bell and its dot match the artboards. The top bar also holds "Đăng xuất", which the artboards do not draw, so with the bell its right side is a few pixels wider than the left, and the tabs sit that much left of center.

## Consequences

- The 85% switch of the S04 automation block is the `jar_alert` switch on the settings screen. The other two rules of that block are slice 6.
- A push to the phone ("Gửi thông báo trên điện thoại" on the artboard) waits for the phase 4 PWA.
- Notifications are not deleted. RLS, still deferred ([ADR-013](ADR-013-workspace-isolation-rls.md)), must cover both tables.

## Rejected

- **A check on every transaction write:** each write path would depend on notifications.
- **A queue of its own:** a second schedule for the same loop over workspaces.
- **One row for the workspace:** read state and switches would be shared.
- **Email off until turned on:** the reminder would rarely reach anyone.
