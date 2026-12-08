# ADR-055: Redesign of the notifications

- Status: Accepted; [ADR-084](ADR-084-navigation-by-task.md) moves search of the wide header into the side and gives the bell a place in the side on every screen from 768px.
- Date: 2026-12-03
- Supersedes: the layout of the list behind the bell and of the notification settings in [ADR-038](ADR-038-notifications.md); the shell row of [ADR-047](ADR-047-redesign-app-shell.md#search-and-the-bell-until-a-screen-draws-them) on the notification settings, its last screen. The rules of ADR-038 stand.

## Context

Part 11 of the [redesign](../specs/ui-redesign.md) rebuilds the list behind the bell and the notification settings. This run is one of the automatic runs of the [record](../specs/ui-redesign-runs.md): each choice below is the one the plan recommended, or follows from it.

## Decision

### The list

- It opens in the overlay of the product's forms: 520px from 768px, where the board draws 480px.
- The chips filter and count the rows that are loaded; what was unread at opening stays marked until the list closes.
- A row's tile follows its read state, not its type.
- Left out: "Đánh dấu đã đọc", as opening the list already marks everything read, so the button would change that rule or do nothing; and "Còn N ngày" before a text, which has no words for the due day or after it.

### The settings

- The screen draws its own header without a bell, and "Thêm giao dịch" below 1024px. The settings card beside it is gone, as the sidebar holds both entries from 768px.
- The note on an unverified address names it. Left out: "Gửi lại email xác thực", which stays on the sign-in screens, and the sentence and the lock that turn the email switch off until verification, which are part 13 (the resend, the sentence, and the lock are superseded by [ADR-063](ADR-063-redesign-password-reset.md)).
- The description of the jar alert keeps "có nhịp chi", which says which jars are told.

### Words that change

The line of the list, its empty words, "Hôm nay" in a time, the phone title "Thông báo", and the title and line of the unverified note.

## Consequences

- No screen draws the shell's row any more. Its code, and the pieces only it or the old screens used, wait for the cleanup run, which asks before deleting a file.
- A failed change of a switch stays a toast, in the look of the toast layer until the cleanup run.
