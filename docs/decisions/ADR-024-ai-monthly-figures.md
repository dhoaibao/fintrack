# ADR-024: The monthly figures of the provider settings screen

- Status: Accepted; [ADR-096](ADR-096-quick-add-model-only.md) no longer records a parse without a result.
- Date: 2026-11-29
- Supersedes: [ADR-020](ADR-020-ai-providers-screen.md) (that the monthly figures are not shown; the rest stands)

## Context

Slice 6 of the [AI quick add spec](../specs/phase-2-ai-quick-add.md) shows in S07 four figures of a calendar month: the number of parses, the share correct on the first try, the average latency, and the number of parses in which the first provider tried failed. The desktop artboard draws them as three cards between the chain and the list (`S-AI-Desktop.dc.html` lines 35–36), and the mobile artboard does not draw them. One of its sentences, "Bạn sửa 4 lần, AI đã ghi nhớ", is not what the records say: learning can be switched off, an item that is left out teaches nothing, and what is learned goes to the rule engine. On 2026-11-29 the user chose to show the figures on a phone too, to average over every parse, to count undone saves, and the wording below, and approved the rest with the plan of the run. Line numbers are those of the snapshot named in [docs/DESIGN.md](../DESIGN.md).

## Decision

### What is counted

- `GET /api/workspaces/{id}/quick-add/parses/figures` answers with numbers only, for the current calendar month in the workspace timezone. A parse belongs to the month in which its record was written, which is after the chain.
- **Parses:** every record, also those that the rule engine read alone.
- **Saved:** every parse that was ever saved, also one that was undone later. The share correct on the first try is of these.
- **Average:** the whole time that the server spent, over every parse. It says how long a parse takes, not how fast a provider is.
- **Fallback:** the parses in which the first profile tried gave no result ([ADR-021](ADR-021-ai-parse-chain.md)), whether a later profile or the rule engine answered.

### What the cards say

| Title | Number | Line under it |
|---|---|---|
| Lượt phân tích tháng {month} | parses | {saved} lượt tạo giao dịch thành công |
| Đúng ngay, không cần sửa | share | {not correct} trong {saved} lượt đã lưu phải sửa hoặc bỏ bớt khoản |
| Thời gian trung bình | {seconds} giây | Dự phòng được dùng {fallback} lần |

- The second line replaces the sentence of the artboard. The other two are the artboard's.
- **Without a number:** the share, when nothing was saved, and the average, in a month without parses, read "Chưa có". The line under the share then reads "Chưa có lượt nào được lưu trong tháng này".
- **A share** is in whole percent. It reads 100% only when every saved parse is correct, and 0% only when none is.
- **An average** that would read "0 giây", under 50 ms, reads "Dưới 0,1 giây". The rule engine alone takes a few milliseconds.
- **Counts** are grouped as in "1.234.567".

### The screen

- **Desktop:** the three cards stand between the chain and the list, as drawn.
- **Phone:** the same cards, in the style of the desktop artboard, are stacked at the end of the screen.
- The figures load and fail on their own, and hold up neither the chain nor the list. After a failure, "Thử lại" reads only the figures.
- They are read again when the screen is opened, and when a parse or a save of the same page ends, also while S02 is open over the screen.

## Consequences

- A parse that the browser gave up on, because S02 was closed or the wait ran out, can be recorded after the figures were read again. They show it the next time they are read, which is also when they show what another device did.
- No index on the time of a parse was added, so the cost of the read can grow with all the parses that a workspace ever made. Add one when the read becomes slow.
