# ADR-052: Redesign of the goals

- Status: Accepted; [ADR-058](ADR-058-redesign-followups.md) gives each turn of the segment its default wallet, and the card switch its touch area back. [ADR-084](ADR-084-navigation-by-task.md) moves search of the wide headers into the side and replaces the goals and debts switch with the plan switch.
- Date: 2026-12-03
- Supersedes: the layout and the forms of S05 in [ADR-036](ADR-036-goals-and-funds.md); the shell row of [ADR-047](ADR-047-redesign-app-shell.md#search-and-the-bell-until-a-screen-draws-them) on the goals and one goal. The rules of ADR-036 stand.

## Context

Part 8 of the [redesign](../specs/ui-redesign.md) rebuilds the goals and funds, one goal, and their forms. This run is one of the automatic runs of the [record](../specs/ui-redesign-runs.md): each choice below is the one the plan recommended, or follows from it.

## Decision

### The screens

- Both stand in `RedesignScope` on `bg` and draw their own header, without a bell from 768px. A phone's list has search, bell, and add, and no avatar.
- Controls the boards leave out stay: "Sửa mục tiêu" on the fund card from 768px, "Rút ra" on one goal from 768px, search and bell on a phone, and "Thêm giao dịch" below 1024px.
- The segment to "Nợ" takes the new look on the goals only; the debts keep the old one until their part.
- A phone has no totals and no suggestion on the list, and no callout on one goal, as its boards draw it. The badge there still says what is left.

### What is hidden

No read holds these, so they are not built: the links "Tất cả", the day a goal was made, and a goal's full history. One goal shows its own transfers among the latest ones the view returns, and no card when there are none. The four templates of the empty board are not built: no goal look fits "Đồ công nghệ", and "Ví dụ 15 tr trong 6 tháng" is a sample figure.

### The forms

- They open as the overlay of the transaction form. Adding and withdrawing are one form with a segment; the amount stays across it, and what one side was refused does not.
- "Số tiền mỗi tháng" is now "Mỗi tháng", "Ngày trong tháng" is "Ngày", and the removal confirms with "Xóa mục tiêu". The goals keep the spelling "Hủy".
- Wallets that cannot be read no longer refuse to open a form with a toast: the form opens and says so, with "Thử lại".
- The fields are the product's: the money field keeps its quick amounts and muted color, where the boards draw a plain figure.

## Consequences

- Write results stay as toasts, in the look of the toast layer until the cleanup run.
- The overview and the debts keep the goals wording they import.
- "Góp gần đây" of one goal can be empty for a goal with older transfers only, and is then left out.
