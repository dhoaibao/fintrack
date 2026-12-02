# UI redesign: automatic runs

Status: draft

The user approved these runs on 2026-12-02. This file records them and the decisions taken in them. It grants no approval of its own.

## Goal

Build parts 3 to 12 of the [UI redesign](ui-redesign.md), one run per part, then remove the old looks and turn on the theme choice, answering later questions with the recommended option.

## Runs

| Order | Run | What | Part of the redesign |
| --- | --- | --- | --- |
| 1 | `redesign-app-shell` | Sidebar and rail, account menu, phone bottom bar, command palette | 3 |
| 2 | `redesign-overview` | The overview and its modals; the current asset chart stays | 4 |
| 3 | `redesign-transactions` | Transactions, the transaction form, transfer, and detail | 5 |
| 4 | `redesign-recurring` | Recurring transactions and the rule form | 6 |
| 5 | `redesign-budget` | Budget setup, plan, and the leftover form | 7 |
| 6 | `redesign-goals` | Goals and funds, goal detail, and their forms | 8 |
| 7 | `redesign-debts` | Debts, debt detail, and their forms | 9 |
| 8 | `redesign-ai` | AI quick add and the AI provider settings | 10 |
| 9 | `redesign-notifications` | The notification dialog and sheet, and notification settings | 11 |
| 10 | `redesign-auth` | Sign-in, sign-up, and email verification | 12 |
| 11 | `redesign-dark-cleanup` | Old looks and legacy tokens removed, then the theme choice turned on | AC-6 |

Part 13 is planned after these runs, and part 14 keeps its own spec and approval.

## Standing approval

- **Commits:** on `main`, after the checks, the review, and the acceptance of each run. Nothing is pushed.
- **Paths a later run may change:** `apps/web/src/**`, `apps/web/index.html`, `packages/ui/src/**`, `apps/e2e/tests/**`, `apps/e2e/src/**`, `docs/DESIGN.md`, `docs/decisions/**`, `docs/specs/ui-redesign.md`, `docs/specs/ui-redesign-runs.md`, `AGENTS.md`.
- **A run stops and asks before:** a push or pull request; deleting a file; a new dependency; a change of the API, the shared schemas, or the database; a path outside the list; a run outside the table, or one that has to be split; a change to approved behavior or to the behavior of an earlier run; a question without one recommended answer; a tree with changes, or `main` behind `origin`.
- **Time:** each run passes its first 45-minute stop and asks at the second.
- **Criteria:** the acceptance criteria of later runs are approved without being read first.
- **Screenshots:** one standing script may start the app on the local ports 3100 and 5273 with the local test database, sign up a throwaway account, add sample records, set `data-theme` to view Dark, read the gallery on port 5180, and save pictures to the scratchpad. Ports 3000 and 5173 are left alone.
- **Standing rules:** a drawn figure that has no data stays hidden; a feature that a board leaves out stays; files, routes, and search parameters keep their names; every run runs `format:check`, `lint`, `typecheck`, `test`, `build`, and the browser suite.

## Decisions

| Run | Phase | Question | Chosen (recommended) | Alternatives | Basis |
| --- | --- | --- | --- | --- | --- |
| 1 | clarify | Which runs are automatic | Parts 4 to 12 and a cleanup run; part 13 planned after | Parts 4 to 13; parts 4 to 12 only | User |
| 1 | clarify | Search and the bell until a screen draws its header | A temporary shell row, removed screen by screen | No row | User |
| 1 | clarify | Drawn controls that need no backend | Build those that only filter or show loaded data; hide export, calendar, and remember me | Hide all; build all | User |
| 1 | clarify | Deleting files | Parts 4 to 12 delete and rename nothing; the cleanup run lists unused files and asks | Pre-approve; delete nothing | User |
| 1 | clarify | Command palette on narrow screens | From 768px with its shortcuts; the phone search button opens it | Hide search on a phone; keep 1024px | User |
| 1 | clarify | The badge beside "Nợ" | Hidden until its meaning is defined | Debts due soon; debts due this cycle | User |
| 1 | clarify | The theme control, drawn two ways | Both: three choices in the account menu, two in the sidebar | Menu only; three in both | User |
| 1 | clarify | Screenshot script | Approved for every run, with test data on the local test stack | Gallery only; ask each run | User |
| 1 | clarify | The workspace box while switching is hidden | A label with the real name and initial, no chevron | A menu with switching off; no box | The redesign spec hides switching and keeps real data |
| 1 | clarify | The collapse button | Switches between sidebar and rail; kept on the device | For the visit only; hidden | M-Customize keeps such a choice in the browser |
| 1 | clarify | Old screens from 768px to 1023px | Their phone layout until their own part | Move every screen now | Part by part order of the redesign spec |
| 1 | clarify | Who the palette preview names | Whoever really read the text | The sample words of the board | The product shows no invented fact |
| 1 | implement | Three spec files that the plan missed | Added to run 1; only how they reach the shell changed | Keep the old names; stop | User |
| 1 | implement | Re-approval with the changes of the run in the tree | Set them aside with a temporary stash and restore them | Approve without commit; stop | User |
| 1 | implement | The add button from 768px to 1023px | In the row above the screen, since the old screens have none there | Lose it until each part | What could be done before stays (redesign spec) |
| 1 | verify | The first 45-minute stop of the run | Continued, as approved | Ask | Standing approval |
| 2 | clarify | Where does the kept asset chart go, with no board for it? | In the place and card look of the hidden Dòng tiền card, titled Tổng tài sản, with 6T and 1N in the 28px segmented control | inside the hero; hidden | Recommended by b-planner |
| 2 | clarify | How are wallet cards colored while wallets have no color field? | By wallet type: bank indigo, e-wallet magenta, cash teal, credit slate, so a wallet keeps its color | hide the row until part 14; color by list order | Recommended by b-planner |
| 2 | clarify | Which parts of a wallet card show? | Initial, name, type and balance from the wallets already loaded; Quản lý ví, Thêm ví, the sub-label, the last four digits and the change this month stay hidden | placeholders | Recommended by b-planner |
| 2 | clarify | What stands beside the total, where the board draws a percent and so với 01/11? | The product's month net with its arrow and tháng này, in the drawn pill style, no percent | hide it; derive a percent no spec defines | Recommended by b-planner |
| 2 | clarify | Which figure cards are built? | Four: income with its sources, spending with its share of income, budget left with pace and per day from the budget view, debt owed from the debts view; no comparison chips or trend lines | two cards; hide budget and debt | Recommended by b-planner |
| 2 | clarify | Is the month stepper in the header built? | No: the current month as a plain label without arrows or chevron, since other months need reads the overview lacks | a working MonthPicker | Recommended by b-planner |
| 2 | clarify | Where do search and the bell go on the overview? | Into the overview header from 768px and the phone band below; the shell row is not drawn on / at any width, through a shell context | keep the shell row above the screen | Recommended by b-planner |
| 2 | clarify | What happens to the desktop hero actions Thêm, Chuyển and Nhập AI? | Dropped as drawn; Nhập AI and Thêm giao dịch sit in the header and transfer stays one step away in the form's Chuyển ví kind | an undrawn Chuyển button | Recommended by b-planner |
| 2 | clarify | Which phone quick actions are built? | Nhập AI, Chuyển ví and Định kỳ as drawn; Góp mục tiêu hidden as it needs a goal chosen first; add stays on the bottom bar | link Góp mục tiêu to /goals; a goal picker | Recommended by b-planner |
| 2 | clarify | Which actions does the suggestion card take? | The product's button to the subject's screen and Để sau, for all four types, in the drawn card look | drawn actions that write or filter elsewhere; Nhắc tôi sau or Bỏ qua wording | Recommended by b-planner |
| 2 | clarify | What of drawn controls that need new rules? | Hide Lịch, Chi tiết, the drag handles of Tùy chỉnh, the per-category comparison and the getting-started card, and list them in ADR-048 | build them | Recommended by b-planner |
| 2 | clarify | Are the chips of Giao dịch gần đây built? | Yes: Tất cả, Chi, Thu and Chuyển ví filter the rows already loaded, with a count line from those rows | hide the chips | Recommended by b-planner |
| 2 | clarify | What does Tùy chỉnh hold? | Six switches with the board's names and icons, no Dòng tiền switch, Khôi phục mặc định on desktop showing every block; dialog from 768px, BottomSheet below; storage key kept | a chart switch | Recommended by b-planner |
| 2 | clarify | How is the budget block drawn? | As the drawn budget card: summary with day and pace, a row per bucket the jar tiles show now with bar, pace marker and pace line, a link to /budget, the no-plan offer kept | jar tiles | Recommended by b-planner |
| 2 | clarify | What layout stands from 768 to 1279px? | The wide composition, wallet and figure grids in two columns, the 352px side column under the main one until 1280px | the phone layout up to 1023px | Recommended by b-planner |
| 2 | clarify | How does a redesigned screen get its ground and width? | A list of redesigned routes in the shell gives / the bg ground, 1136px content and 32px margins | each screen paints its own ground | Recommended by b-planner |
| 2 | clarify | How do blocks load and fail? | With the board's region states, Đang tải and Không tải được khối này with Thử lại, under each block's own title | the old messages | Recommended by b-planner |
| 2 | clarify | How wide is the run's web scope? | apps/web/src/** so that specs starting on / are covered; other screens change only in spec files and test setup | a file list that may miss specs | Recommended by b-planner |
| 2 | clarify | Which plan steps go to a b-worker? | None, as the steps share tokens, copy and layout | the Tùy chỉnh overlay as a worker step | Recommended by b-planner |
| 2 | implement | Colors of the category bar | The tint of each category, as its row draws it | The chart colors of F06 | Main board; the new design wins |
| 2 | implement | The label that followed a picked part of the bar | Dropped, as every row says share and amount | Keep it | Main board |
| 2 | implement | Percent used and what is left on the jar tiles | Said by the amounts and the pace line of the budget card | Keep the tiles | Main board and the plan |
| 2 | review | Follow-ups left by the overview: shared budget helpers, wide figure cards under a failed read, the phone loading order, the loading gap before the workspace, a flaky toast test | Deferred to the cleanup run | Another review round in run 2 | Review verdicts of run 2 |
| 2 | verify | The first 45-minute stop of the run | Continued, as approved | Ask | Standing approval |
| 3 | clarify | Where do search and the bell go on /transactions? | From 768px search is the drawn 180px field in the list toolbar and no bell, as drawn and as ADR-047 says; below 768px the header's 44px search and bell; no shell row at any width | keep the shell row; a bell in the wide header | Recommended by b-planner |
| 3 | clarify | Does the phone header of /transactions keep the account avatar? | No, as drawn: only the overview band draws it on a phone, and the sidebar holds it from 768px | an undrawn avatar in the phone header | Recommended by b-planner |
| 3 | clarify | What does Tìm kiếm in the list toolbar do? | Opens the command palette, as its ⌘K key says and as the shell field does | a text search over the month's rows that no spec defines | Recommended by b-planner |
| 3 | clarify | Is Lọc built, and how? | Yes, over the loaded month: categories of its rows with counts, wallets as chips, amount Từ and Tối đa, applied chips and Xóa tất cả, in page state, kept across months, also on a phone after the chips | hidden; desktop only | Recommended by b-planner |
| 3 | clarify | How do Lọc and the kind chips combine? | Both narrow the rows; chip counts and Áp dụng · N giao dịch count what Lọc leaves; a transfer fails a category filter and passes a wallet filter by either wallet | chips counting the whole month | Recommended by b-planner |
| 3 | clarify | Where does the detail stand at each width? | The drawn 340px side card from 1024px, as today, and the full-screen view of M-TxDetail-Mobile below 1024px | the side card only from 1280px; a dialog from 768 to 1279px | Recommended by b-planner |
| 3 | clarify | Which month control does the header use? | The shared MonthPicker: arrows and the month grid, any month, in the wide header and beside Định kỳ on a phone | arrows without the grid | Recommended by b-planner |
| 3 | clarify | Which summary cards are built? | Thu and Chi with their counts, and Chênh lệch with Chưa tính N lượt chuyển ví or Thu trừ chi trong tháng; a phone shows Thu and Chi | keep the name Còn lại | Recommended by b-planner |
| 3 | clarify | How far does the redesign reach into Cần xác nhận? | Its heading, warning count badge, line and grid of two from 768px; the item cards keep their look until redesign-ai, as S02 shares them | restyle the S02 item card now | Recommended by b-planner |
| 3 | clarify | What overlay is the transaction form, and what is its title? | A 520px dialog from 768px and a BottomSheet below, its trigger made optional; titles stay Thêm giao dịch and Sửa giao dịch for every kind | Chuyển ví as the title, which changes run 2's overview test; the old side sheet | Recommended by b-planner |
| 3 | clarify | Which fields does the form use? | Kind segments, the money field, Tên giao dịch, a Select of categories with tint tiles and of wallets with balances, DatePicker, TimePicker, Ghi chú, Hủy before Lưu; Tạo danh mục mới and Thêm ví hidden | native selects and inputs | Recommended by b-planner |
| 3 | clarify | How does delete work and look? | Immediate with the 8 s Hoàn tác toast as now, from Xóa in the detail; the toast keeps its look until redesign-dark-cleanup puts the toast layer in the new scope | a confirm dialog no board draws; restyle every toast now | Recommended by b-planner |
| 3 | clarify | Is the row menu of F00 and F11 (Thao tác) built? | No: no S03 board draws it and Nhân bản and Tạo lịch định kỳ are part 13; Sửa and Xóa stay in the detail | a menu with Sửa and Xóa only | Recommended by b-planner |
| 3 | clarify | How does the empty month look? | The shared empty view as S03-TxEmpty draws it, also on the overview's empty month with its actions unchanged; a phone keeps the quick-add field and the off import (Sắp có), which its board leaves out | a copy for S03 alone | Recommended by b-planner |
| 3 | clarify | What colors does a transfer icon take? | The neutral surface-2 and text-2 tokens in category-visuals, so S01 and S03 agree and Dark works, since the ink tokens have no Dark value | keep ink-100 and ink-700 | Recommended by b-planner |
| 3 | clarify | At which widths do the parts change? | Header, three cards, toolbar, table and pending in two columns from 768px; the phone layout below 768px; only the detail keeps 1024px | the wide layout from 1024px | Recommended by b-planner |
| 3 | clarify | How does the screen load and fail? | Placeholders of the cards, then of the list card, in loaded order at both widths; the list fails as one region, Không tải được giao dịch with Thử lại; Cần xác nhận loads and fails alone; the header never waits | the old messages | Recommended by b-planner |
| 3 | clarify | How does the form share the unreadable-amount message? | packages/ui exports UNREADABLE_AMOUNT and the form uses it | keep the form's own copy of the string | Recommended by b-planner |
| 3 | clarify | How wide is the run's web scope? | apps/web/src/** as in run 2; other screens change only in spec files and test setup, and in the form and empty view they open | a file list that may miss specs | Recommended by b-planner |
| 3 | clarify | Which plan steps go to a b-worker? | None, as the steps share the row, form and copy decisions | the form as a worker step | Recommended by b-planner |
| 3 | implement | Search in a month with no list | The field moves into the header, so that search stays within reach | No search in an empty or failed month | What could be done before stays (redesign spec) |
| 3 | implement | The form when a device turns while it is open | Dialog or sheet is settled as it opens | Follow the width and lose what was typed | What could be done before stays |
| 3 | implement | The amount panel of the form in Dark | Given the border that the board draws | Leave it without an edge | M-TxForm boards |
| 3 | implement | A palette case that pressed search while the month was read | Waits for the empty month, and checks what it checked | Keep the field in the header while loading | The loading state keeps the field where the list holds it |
| 3 | implement | The key-hint browser step that wants the bell beside search at 1024px | Checks the bell on a screen that still has the shell row | Drop the check | The transactions draw no bell from 768px |
| 3 | review | Follow-up: holding add no longer opens quick add on the transactions from 768 to 1023px | Deferred to the cleanup run | Another review round in run 3 | Review verdicts of run 3 |
| 3 | verify | The first 45-minute stop of the run | Continued, as approved | Ask | Standing approval |
| 4 | clarify | Where do search and the bell go on /transactions/recurring? | No shell row; from 768px the header holds run 3's 180px Tìm kiếm field before Thêm lịch định kỳ and no bell, as ADR-047 and ADR-049 say; below 768px the sub-page keeps neither, as now | keep the shell row; a wide bell; only the shortcut | Recommended by b-planner |
| 4 | clarify | What does the header hold at each width? | From 768px the breadcrumb Giao dịch › Giao dịch định kỳ (link to /transactions), h1, subtitle, search and a 38px primary Thêm lịch định kỳ; below 768px back, the 17px title and a 44px primary add | the phone header up to 1023px | Recommended by b-planner |
| 4 | clarify | Which sidebar entry is current on this route? | Định kỳ stays current as run 1 built it; the board's Giao dịch highlight is a departure in ADR-050 | mark Giao dịch, which changes run 1's behavior | Recommended by b-planner |
| 4 | clarify | What stands at the top of the list card, where the board draws Chi cố định … ₫/tháng · thu … ₫/tháng? | N lịch định kỳ from the loaded rules; the per-month sums stay hidden, as no spec defines a monthly amount for daily, weekly, yearly or interval rules | sum monthly rules only; normalize every frequency to a month | Recommended by b-planner |
| 4 | clarify | Are the chips Tất cả, Đang chạy and Tạm dừng built, and how? | Yes, over the loaded rules in page state: Đang chạy active, Tạm dừng paused with its count badge as drawn, ended rules under Tất cả only; a chip that leaves nothing says Không có lịch thuộc nhóm này with Xem tất cả, as S03 does | hidden; counts on every chip | Recommended by b-planner |
| 4 | clarify | How does a rule row read? | As drawn: 36px tile, name, schedule · wallet, signed amount, then Lần tới dd/mm/yyyy or a 20px badge (warning when paused for an invalid wallet or category, else neutral) and the reason in product words | the board's dd/mm and Ví X đã lưu trữ | Recommended by b-planner |
| 4 | clarify | How does Cách hoạt động look? | From 1024px a 340px card beside the list with the board's three lines; from 768 to 1023px the same card under the list; below 768px the primary-soft callout with the info icon and the board's two sentences | the old 8 and 4 grid; the desktop card on a phone | Recommended by b-planner |
| 4 | clarify | At which widths do the parts change? | Header, chips and list in the wide look from 768px; list and Cách hoạt động in two columns from 1024px, as a 340px column beside the rail leaves the list too narrow at 768px; the sub-page below 768px | two columns from 768px | Recommended by b-planner |
| 4 | clarify | What overlay is the rule form? | Run 3's FormOverlay, exported with a description prop: 520px dialog from 768px with Nhập khoản tiền và lịch lặp lại under the title when adding, BottomSheet below, settled as it opens; titles kept | a copy of the overlay; the old side sheet | Recommended by b-planner |
| 4 | clarify | Which fields does the form use? | SegmentedControl, MoneyInput, Tên giao dịch, Select Danh mục and Ví with run 3's option helpers, Select Lặp lại, Sau mỗi with its unit, Select Ngày N, DatePicker Bắt đầu từ and Ngày kết thúc, Select Kết thúc, Ghi chú, paired as drawn | native controls | Recommended by b-planner |
| 4 | clarify | How does the unit of Sau mỗi stand inside its field? | packages/ui Input gains an optional suffix shown at the end of the field in text-muted, with a spec case and a gallery entry | a hand-built field in recurring; the unit beside the field as today | Recommended by b-planner |
| 4 | clarify | Where do Tạm dừng, Tiếp tục and Xóa lịch stand in an edit? | In the phone board's row above the footer, in sheet and dialog: Tạm dừng or Tiếp tục secondary, Xóa lịch soft danger, the hints above it, then Hủy before Lưu thay đổi | in the dialog footer beside Hủy; a row menu | Recommended by b-planner |
| 4 | clarify | How does the remove dialog look and read? | The redesign alert dialog (420px, 24px from a phone's sides): 44px danger-soft trash tile, Xóa lịch “{tên}”?, the text, then Hủy and danger Xóa lịch as drawn, replacing Xóa; Hủy keeps the product spelling over the board's Huỷ | keep Xóa; adopt Huỷ | Recommended by b-planner |
| 4 | clarify | Which other screens open the rule form? | None: the S03 Định kỳ entry, the overview Định kỳ tile and upcoming rows and the sidebar only link to the route and stay as they are; Tạo lịch định kỳ from a transaction stays part 13 | open the form from the overview | Recommended by b-planner |
| 4 | clarify | How does the screen load and fail? | Header never waits, add held in place and off until the lists load; placeholders of count, chips and rows in loaded order at both widths; a failed read replaces the list card with the product error and Thử lại; empty uses the redesign EmptyState | old states | Recommended by b-planner |
| 4 | clarify | How is the search field shared? | Run 3's field moves to a new apps/web/src/shell/search-field.tsx used by S03 and S03b with the same markup | a second copy in recurring | Recommended by b-planner |
| 4 | clarify | How wide is the run's web scope? | apps/web/src/** as in runs 2 and 3; other screens change only in spec files, test setup and the shared parts they export | a file list that may miss specs | Recommended by b-planner |
| 4 | clarify | Which plan steps go to a b-worker? | None, as the steps share the row, form and copy decisions | the rule form as a worker step | Recommended by b-planner |
| 4 | implement | A monthly day that was emptied in the old field | The new field offers the days and the last day alone | An empty option | M-RuleForm boards |
| 4 | implement | Focus after the removal dialog closes | Back to "Xóa lịch" | Where the library leaves it | The sheet under it stays open |

