# ADR-049: Redesign of the transactions

- Status: Accepted; [ADR-084](ADR-084-navigation-by-task.md) moves search out of the wide header into the side, and replaces the button "Định kỳ" with the tabs Giao dịch and Định kỳ.
- Date: 2026-12-03
- Supersedes: the layout of S03 and of the empty month of S08; the shell row of [ADR-047](ADR-047-redesign-app-shell.md#search-and-the-bell-until-a-screen-draws-them) on `/transactions`.

## Context

Part 5 of the [redesign](../specs/ui-redesign.md) rebuilds S03 with the transaction form, the detail, delete and undo, and the empty, loading, and failed states. This run is one of the automatic runs of the [record](../specs/ui-redesign-runs.md): each choice below is the one the plan recommended, or one taken while building.

## Decision

### The screen

- It stands in `RedesignScope` on `bg`, up to 1136px. The layout changes at 768px; only the detail changes at 1024px, as before.
- From 768px the header holds the month with its counts, "Định kỳ", the month picker, and "Thêm giao dịch". There is no bell, as drawn. On a phone it holds the month, search, and the bell, with no avatar, then the month picker and "Định kỳ".
- "Tìm kiếm" stands in the toolbar of the list, where it opens the command palette, and keeps that place while the month loads. In an empty or a failed month there is no list, so the field moves into the header, which the boards do not draw, to keep search within reach.
- The cards are "Thu", "Chi", and "Chênh lệch", which replaces "Còn lại"; a phone shows the first two.
- "Cần xác nhận" takes its new heading and two columns. Its item cards are those of S02 and keep their look until part 10; in Dark they stay light, while the theme choice is closed.

### The filter

"Lọc" narrows the loaded month and nothing else. It is page state: no search parameter, kept while the month changes, cleared after a quick-add save.

- Categories of the month's rows with their counts, five and then "Xem thêm"; wallets as chips; the amount "Từ" and "Tối đa". A transfer has no category and is of both wallets.
- What is chosen applies with "Áp dụng", and "Xóa lọc" empties the sections. The applied filters are listed with a button each and "Xóa tất cả".
- The kind chips count what "Lọc" leaves; the cards and the header stay those of the whole month.

### The detail, delete, and the form

- The detail is a 340px card from 1024px and the whole screen below. Its time is labelled "Thời gian".
- Delete stays immediate with the 8-second "Hoàn tác". The toasts keep their look until the cleanup run, as their layer stands outside every redesigned screen.
- The form is a 520px dialog from 768px and a bottom sheet below, wherever it opens. Which of the two is settled as it opens, so that turning a device keeps what was typed.
- Its title stays "Thêm giao dịch" or "Sửa giao dịch" for every kind, where the transfer board says "Chuyển ví". "Hủy" keeps the product's spelling.
- "Tạo danh mục mới", "Thêm ví", the row menu, "Nhân bản", and "Tạo lịch định kỳ" are not built: they are part 13 or undrawn on S03.

### Shared with other screens

- The empty view is that of S03-TxEmpty also in the empty month of the overview. Statement import is a line that says "Sắp có", no control. A phone keeps the quick-add field and that line, which its board leaves out.
- A transfer's icon is neutral on every screen: its former colors had no Dark value.
- `BottomSheet` opens without a trigger, and `packages/ui` exports the message for an unreadable amount.

## Consequences

- The form looks new over screens that are not yet redesigned, as the command palette does.
- At 1440px the layer of "Lọc" reaches the edge of the window: the shared layer keeps no margin there. The cleanup run can give it one.
- A phone keeps no month difference and no table heads; its rows say category, wallet, amount, and time.
