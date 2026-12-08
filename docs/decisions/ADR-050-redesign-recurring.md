# ADR-050: Redesign of the recurring rules

- Status: Accepted; [ADR-058](ADR-058-redesign-followups.md) gives a titled rule its category back. [ADR-084](ADR-084-navigation-by-task.md) replaces the phone back button of the rule screen with the tabs and the phone bar, and moves search of the wide header into the side.
- Date: 2026-12-03
- Supersedes: the layout and the form of [ADR-035](ADR-035-recurring-rules-screen.md) on `/transactions/recurring`; the shell row of [ADR-047](ADR-047-redesign-app-shell.md#search-and-the-bell-until-a-screen-draws-them) there.

## Context

Part 6 of the [redesign](../specs/ui-redesign.md) rebuilds the recurring rules with their form and the dialog that removes one. This run is one of the automatic runs of the [record](../specs/ui-redesign-runs.md): each choice below is the one the plan recommended.

## Decision

### The screen

- It stands in `RedesignScope` on `bg`, up to 1136px. The header and the list change at 768px; the list and "Cách hoạt động" stand side by side from 1024px, as a 340px column beside the rail leaves the list too narrow at 768px.
- From 768px the header holds the way "Giao dịch" › "Giao dịch định kỳ", the title and its line, "Tìm kiếm", and "Thêm lịch định kỳ". There is no bell. A phone keeps the header of a sub-page with a primary add.
- The sidebar keeps "Định kỳ" as the current entry, where the board marks "Giao dịch".
- The header does not wait: add stands in its place and is off until the lists are read.

### The list

- Over it stands "N lịch định kỳ". The monthly sums of the board are hidden: no rule says what a daily, weekly, yearly, or interval rule adds to a month.
- The chips "Tất cả", "Đang chạy", and "Tạm dừng", the last with its count, narrow the loaded rules; an ended rule is under "Tất cả" alone. A chip that leaves nothing says "Không có lịch thuộc nhóm này" with "Xem tất cả".
- A row keeps the full date and the product's words for why it is paused, where the board shortens both.

### The form and the removal

- The form is a 520px dialog from 768px and a bottom sheet below, the overlay of the transaction form. Its fields are those of the redesign; the unit stands at the end of "Sau mỗi".
- In an edit, "Tạm dừng" or "Tiếp tục" and "Xóa lịch" stand in a row above "Hủy" and the save button.
- The monthly day offers the days and "Ngày cuối tháng", and a picked day cannot be emptied. A new rule that starts on the 29th to the 31st has no day until one is picked, and saving asks for it.
- The removal asks in the alert dialog with "Hủy" and "Xóa lịch", and gives the focus back to the button that asked.

### Shared parts

`Input` takes a suffix that describes its field. The overlay of the transaction form, its category and wallet options, and the search field of a screen's header are shared; none changes what S03 shows.

## Consequences

- "Cách hoạt động" says the three lines of the board from 768px and two sentences on a phone.
- On a phone the line under a name can take two rows beside the full date.
- The saved notices keep the look of the toast layer until the cleanup run.
