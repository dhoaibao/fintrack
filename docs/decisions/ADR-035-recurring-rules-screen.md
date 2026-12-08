# ADR-035: The screen that manages recurring rules

- Status: Accepted; [ADR-050](ADR-050-redesign-recurring.md) redesigns the screen and its form. [ADR-084](ADR-084-navigation-by-task.md) makes the rule screen a tab of Giao dịch with the phone bar, without its back button.
- Date: 2026-11-30
- Supersedes: nothing. It adds one control to the transactions page, which the `S-Tx` artboard does not draw.

## Context

Slice 2c of [Phase 3](../specs/phase-3-financial-planning.md) builds the screen for recurring rules. [ADR-033](ADR-033-recurring-and-period-job.md) asks for this record first, because the canvas has no artboard for the screen. [ADR-034](ADR-034-recurring-rules-backend.md) fixed the behavior and the API, and neither changes here.

On 2026-11-30 the user asked for the rest of phase 3 to be built by recommendation, without further questions. This design is accepted under that instruction. The user did not review it item by item.

## Decision

### Where it lives

- The route is `/transactions/recurring`. The transactions page opens it with a secondary button of the repeat icon and "Định kỳ". On a wide screen it sits in the header beside "Thêm giao dịch". On a phone it has a row of its own under the title, and is named "Giao dịch định kỳ". Beside the month control, even an icon alone wrapped the title and the month onto two lines at 390px.
- On a wide screen the shell stays, with the transactions tab active. On a phone the page has its own header (back, title, add) and hides the shell header and the bottom bar, as the AI provider settings do.

### Layout

- At 1440px: a header with the title "Giao dịch định kỳ", the line "Tự ghi các khoản thu, chi lặp lại vào ngày đến hạn." and a primary button "Thêm lịch định kỳ". Below it, a 12-column grid: the list card takes 8 columns and a "Cách hoạt động" card takes 4.
- At 390px: one column, the list card first.
- A row looks like a transaction row: the category tile, the title (or the category name when there is none, [ADR-010](ADR-010-transaction-title.md)), the schedule in words, "Danh mục · Ví", the amount, and the status. The status sits under the amount on a wide screen, and under the text on a phone, where the next date beside it left the name too little room.
- The list keeps the order of the API, which is the order of creation. It has no groups.
- The "Cách hoạt động" card says: "Mỗi giao dịch được ghi lúc 00:00 ngày đến hạn và sửa riêng được.", "Tạm dừng thì những ngày trong lúc dừng được bỏ qua.", and "Xóa lịch không xóa các giao dịch đã ghi."

### States

| State | What the screen shows |
| --- | --- |
| Loading | Skeleton rows, labelled "Đang tải lịch định kỳ" |
| Load error | "Không tải được lịch định kỳ. Vui lòng thử lại." and a button "Thử lại" |
| Empty | The repeat icon, "Chưa có lịch định kỳ", "Thêm lương, tiền nhà, hóa đơn điện hay Netflix để FinTrack tự ghi mỗi kỳ.". The owner gets "Thêm lịch định kỳ"; a member reads "Chủ sở hữu chưa thêm lịch nào." |
| Active rule | "Lần tới dd/mm/yyyy" |
| Paused by the owner | A neutral badge "Tạm dừng" |
| Paused, `wallet_invalid` | The same words in the warning tint, and "Ví không còn dùng được. Đổi ví rồi tiếp tục." |
| Paused, `category_invalid` | The same words in the warning tint, and "Danh mục không còn phù hợp. Đổi danh mục rồi tiếp tục." |
| Ended | A neutral badge "Đã kết thúc" |
| Member | No add button, rows that do not open, and "Chỉ chủ sở hữu thêm, sửa hay xóa được lịch định kỳ." The server still answers `403` to a write. |

The schedule in words: "Hằng ngày" or "Mỗi 3 ngày"; "Hằng tuần · Thứ Hai" or "Mỗi 2 tuần · Thứ Hai"; "Hằng tháng · ngày 5", "Hằng tháng · ngày cuối tháng", or "Mỗi 3 tháng · ngày 5"; "Hằng năm · 15/03" or "Mỗi 2 năm · 15/03". A rule with an end date adds "· đến 31/12/2027".

### The form

- The form is the bottom sheet that the transaction form uses, on both layouts. The URL does not record it. Its titles are "Thêm lịch định kỳ" and "Sửa lịch định kỳ".
- Fields: "Loại" ("Chi" or "Thu"), "Số tiền", "Tên giao dịch" (placeholder "Ví dụ: Tiền nhà"), "Danh mục" (of the chosen kind), "Ví", "Lặp lại" ("Hằng ngày", "Hằng tuần", "Hằng tháng", "Hằng năm"), "Lặp lại sau mỗi" (1 to 365, with the unit), "Ngày trong tháng" for a monthly rule (1 to 28, or "Ngày cuối tháng"), "Bắt đầu từ", "Kết thúc" ("Không kết thúc" or "Vào ngày" with a date), and "Ghi chú".
- The title and the note may stay empty.
- A weekly rule shows "Lặp vào {thứ} hằng tuần, theo ngày bắt đầu." A yearly rule shows "Lặp vào ngày {dd/mm} hằng năm."
- The monthly day starts as the day of the start date when that is 1 to 28. Otherwise it starts empty and must be chosen.
- The user never types an RRULE. The form builds it with the shared formatter.
- The form does not compute the next date, which is the job of the API. The saved row shows it.
- Buttons: "Hủy", and "Lưu lịch" for a new rule or "Lưu thay đổi" for an edit.

### Editing

- Only the fields that changed are sent. A change of the schedule sends the RRULE and the start date together.
- When the schedule changes and the stored start date is before today, the start date moves forward. A rule that stays weekly moves to the first date of today or later with the same weekday, and a rule that stays yearly to the same day and month, because those come from the start date. Every other change moves it to today. A warning says: "Lịch mới tính từ ngày bắt đầu. Những ngày lịch cũ chưa kịp ghi sẽ bị bỏ qua."
- "Tạm dừng", "Tiếp tục", and "Xóa lịch" are in the owner's edit sheet, on both layouts. A row opens the sheet. An ended rule offers edit and delete only.
- A paused rule shows "Tiếp tục từ hôm nay. Những ngày đã qua khi tạm dừng không được ghi."
- While the form holds unsaved changes, "Tạm dừng" and "Tiếp tục" are off, and the sheet says "Lưu hoặc hủy thay đổi trước khi tạm dừng hay tiếp tục.". Either one closes the sheet, so it would drop what was typed. A rule paused for its wallet or category is therefore saved first and resumed next.
- Delete asks first, in an alert dialog: "Xóa lịch “{tên}”?", "Lịch sẽ không ghi giao dịch mới. Các giao dịch đã ghi vẫn giữ nguyên.", with "Xóa" and "Hủy". There is no undo, because the API has none.
- Notices after a write: "Đã thêm lịch định kỳ", "Đã lưu thay đổi", "Đã tạm dừng", "Đã tiếp tục", "Đã xóa lịch định kỳ".

### Error messages

| Field | Message |
| --- | --- |
| Amount | "Nhập số tiền lớn hơn 0." |
| Title | "Tên giao dịch tối đa 100 ký tự." |
| Category | "Chọn danh mục phù hợp." |
| Wallet | "Chọn ví hợp lệ." |
| Interval | "Nhập số từ 1 đến 365." |
| Monthly day | "Chọn ngày trong tháng." |
| Start date | "Ngày bắt đầu phải từ hôm nay trở đi." |
| Yearly rule on 29 February | "Lịch hằng năm không bắt đầu được vào ngày 29/02." |
| End date missing | "Chọn ngày kết thúc." |
| End date before the start | "Ngày kết thúc phải từ ngày bắt đầu trở đi." |
| Note | "Ghi chú tối đa 500 ký tự." |

Any other API error uses the message mapping that the other screens use. Colors are tokens that the web app already uses, and sizes come from the tokens or the canvas.

## Consequences

- The transactions page holds one control that the artboard does not draw. On a phone it adds a row above the list.
- The command palette and the settings card do not list the screen.
- The screen does not list the transactions that a rule created.

## Rejected

- **A page under settings:** a phone has no settings card, so it could not be reached there.
- **A block on the budget screen:** it would tie the rules to a budget plan.
- **A form page with its own URL:** more routing for little gain.
- **A text field for the RRULE:** users cannot read it.
- **Pause and delete buttons on each row:** the two layouts would differ.
