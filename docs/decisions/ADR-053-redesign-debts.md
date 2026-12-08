# ADR-053: Redesign of the debts

- Status: Accepted; [ADR-084](ADR-084-navigation-by-task.md) moves search of the wide headers into the side and replaces the goals and debts switch with the plan switch.
- Date: 2026-12-03
- Supersedes: the layout and the forms of S06 in [ADR-037](ADR-037-debts.md); the shell row of [ADR-047](ADR-047-redesign-app-shell.md#search-and-the-bell-until-a-screen-draws-them) on the debts and one debt. The rules of ADR-037 stand.

## Context

Part 9 of the [redesign](../specs/ui-redesign.md) rebuilds the debts, one debt, and their forms. This run is one of the automatic runs of the [record](../specs/ui-redesign-runs.md): each choice below is the one the plan recommended, or follows from it.

## Decision

### The screens

- Both stand in `RedesignScope` on `bg` and draw their own header, without a bell from 768px. A phone's list has search, bell, and add, and no avatar.
- Controls the boards leave out stay: search and bell on a phone, "Thêm giao dịch" below 1024px, and the row "Trả thêm mỗi tháng" in the strategy card of a phone.
- The total card keeps the projection chart, the monthly minimum, and the interest left, where the boards draw one paid share over all debts.
- "Nhắc tôi" opens the notification settings; the boards' "Nhắc tôi sau" would be a snooze, which nothing holds.
- The segment to "Mục tiêu & quỹ" takes the new look on the debts too.

### What is hidden

No read holds these, or they would be a figure nobody stored, so they are not built: the change against last month (the badge says what was paid this month instead), the paid share over all debts, the periods left of a loan (its row says the due day or the rank), "Xuất báo cáo", the payment history of one debt, a snooze, and the badge on "Nợ" in the sidebar.

### The forms

- They open as the overlay of the transaction form.
- "Hiện tại" of the extra amount is the month the read returns. "Nếu trả thêm" is simulated in the browser from the typed amount with the shared function the API uses; nothing is written until "Lưu".
- The extra amount is the product's money field: empty or "0" means none, and it says itself what it cannot read.
- Words that change: the phone title is "Nợ"; "Trả tối thiểu mỗi tháng" is now "Trả tối thiểu"; the removal confirms with "Xóa khoản nợ"; the line under "Snowball" and "tiền lãi" in the saving sentence follow the boards. The debts keep the spelling "Hủy".
- The fields are the product's: the money fields keep their quick amounts and muted color, where the boards draw a plain figure.

## Consequences

- Write results stay as toasts, in the look of the toast layer until the cleanup run.
- The overlay of a debt that the bell opens, and the fields that the goals share, keep their output.
- Tests of the shell row use the settings pages. No screen with the row is left on a phone outside a sub-page; the cleanup run removes that branch.
