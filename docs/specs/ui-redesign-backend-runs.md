# UI redesign: automatic runs of the backend parts

Status: implemented

The record of the program `ui-redesign-backend-runs`. It grants no approval of its own.

## Goal

Build the eleven items of parts 13 and 14 of the [UI redesign](ui-redesign.md), as the approved [spec](ui-redesign-backend.md) describes them, one vertical slice per run ([ADR-061](../decisions/ADR-061-redesign-vertical-slices.md)).

## Runs

| Order | Run | What | Items | Independent review |
| --- | --- | --- | --- | --- |
| 1 | `redesign-backend-spec` | The spec, ADR-061, and this record; no product code | - | Not expected: documents only |
| 2 | `redesign-tx-menu-categories` | The transaction row menu with duplicate and a rule from a transaction; custom categories | 7, 8 | Yes: a new write route |
| 3 | `redesign-password-reset` | Forgot password, the reset mail, a new password; the email lock | 6, 11 | Yes: authentication |
| 4 | `redesign-wallets` | The wallet screen: create, edit, order; colored wallet cards | 5 | Yes: migration, data integrity |
| 5 | `redesign-wallet-archive` | Archive and restore a wallet | 5 | Yes: data integrity |
| 6 | `redesign-balance-adjustment` | Balance adjustment | 5 | Yes: migration, data integrity |
| 7 | `redesign-overview-cash-flow` | The cash-flow chart; spending by category against last month | 1, 4 | By risk |
| 8 | `redesign-overview-changes` | Monthly changes; trend lines and chips | 2, 3 | By risk |
| 9 | `redesign-workspaces` | Create and switch workspaces | 9 | Yes: permissions, isolation |
| 10 | `redesign-getting-started` | The getting-started card; the specs marked implemented | 10 | By risk |

## Where the program stands

The user stopped the program on 2026-12-04, after run 8. Runs 1 to 8 are committed on `main` and pushed. On 2026-12-08 the user approved run 9 again as a run of its own, as the chain of run 8 was gone, and then run 10 the same way. Both are committed on `main`, and the program is closed: every item of the [spec](ui-redesign-backend.md) is built. The items carried over below stay open as known follow-ups.

### Run 9: `redesign-workspaces`

- Builds [item 9](ui-redesign-backend.md#9-create-and-switch-workspaces), AC-13 and AC-14, as [ADR-082](../decisions/ADR-082-redesign-workspaces.md) records.

### Run 10: `redesign-getting-started`

- Builds [item 10](ui-redesign-backend.md#10-getting-started-card), AC-15, as [ADR-083](../decisions/ADR-083-redesign-getting-started.md) records, and closes the program.

### Carried over

| From | What | Possible way |
| --- | --- | --- |
| Run 8 review, R1-1 | The insights read costs much more: a budget view for each of six periods one after another, also without a plan, and a read of the balances for each month end of a card. Not measured | Stop early without a plan, read together, reuse the view of the open period |
| Run 8 review, R1-2 | The insight module imports `dayAfter` from a file of the transaction module, a third copy of day arithmetic | Move the day helpers to `packages/shared` |
| Run 7 | `assets` stays in the insights answer, unread, and `apps/web/src/overview/assets-chart.tsx` holds the cash-flow card under its old name | Drop the field; renaming or removing the file needs the user's approval |
| Runs 6 and 8 | An amount of 999.999.999.999 is cut in a figure card at 1280px and on a phone, and in the wide transaction table | A smaller figure or a wider column |
| Run 7 | The implemented [phase 3 spec](phase-3-financial-planning.md) still describes the chart of total assets | Leave it, or mark it |
| Runs 4 and 8 | Two timing tests of `apps/eval` can fail while the machine is busy, and pass alone | Done: their limits were raised by the [debt follow-ups](debt-followups.md) |
| Run 10 review, R1-1 | An open step of the getting-started card was named by its title and its line, where ADR-083 names it by its title | Done: the title names it and the line describes it, run `nav-cleanup` |
| Run 10 review, R1-2 | A later failed read of the card keeps its last answer, where ADR-083 hid it after any failed read | Done: ADR-083 now says a failed first read hides it and a later one keeps the last answer, as every overview block does, run `nav-cleanup` |

### For later work

- No run is left. A follow-up above needs its own request and approval.
- The run folders under `.b-agentic/runs/` are local and not committed.
- Browser specs use client addresses up to 198.51.100.220 and 203.0.113.1 to 2. Picture scripts have used up to 198.51.100.254. Integration specs use up to 198.19.8.

## Standing approval

Given by the user on 2026-12-03, in the approval round of run 1.

- **Commits:** on the current branch, `main`, after the checks, the review, and the acceptance of each run. Nothing is pushed.
- **Paths a later run may change:** `apps/api/src/**`, `apps/api/test/**`, `apps/api/drizzle/**`, `apps/web/src/**`, `packages/shared/src/**`, `packages/ui/src/**`, `apps/e2e/tests/**`, `apps/e2e/src/**`, `docs/DESIGN.md`, `docs/decisions/**`, `docs/specs/architecture.md`, `docs/specs/ui-redesign.md`, `docs/specs/ui-redesign-remaining-runs.md`, `docs/specs/ui-redesign-backend.md`, `docs/specs/ui-redesign-backend-runs.md`, `AGENTS.md`.
- **A run stops and asks before:** a push or pull request; deleting a file; a new dependency, a lockfile change, or another version of Better Auth; a path outside the list, a protected path, or a likely-secret file; a migration that drops or rewrites existing rows; a change under `.github/` or `infra/`; a run outside the table, or one that has to be split; a change to an approved acceptance criterion, or to behavior of an earlier run or ADR that the answers do not cover; a refusal to chain a run to the one before; a question without one recommended answer, or one that is the user's; a tree with changes, or `main` behind or diverged from `origin`; three failed checks, three reviews that need fixes, three failed acceptances, or a blocked acceptance.
- **Screenshots** (given in run 2): one script may start the app on the local ports 3100 and 5273 with the local test database, sign up a throwaway account, add sample records, and save pictures to the scratchpad. Ports 3000 and 5173 are left alone.
- **Time:** each run passes its first 45-minute stop and asks at the second.
- **Criteria:** the acceptance criteria of later runs are approved without being read first.

## Settled without asking

Values that no question settled. The user approved them as part of the [spec](ui-redesign-backend.md), whose sections hold them in full.

- **Categories:** top level; the name has 1 to 100 characters and differs, ignoring case, from the others of its kind; income or expense follows the picker; the icon is one of the existing ones and the color one of the eight tints.
- **Row menu:** "Đổi danh mục" stays out; "Tạo lịch định kỳ" fills a monthly rule on the transaction's day and is not offered for a transfer.
- **Password reset:** a link of 30 minutes that works once; 45 seconds before sending again; 3 requests a minute for one address of the client; the same answer for an unknown address; an invalid link takes the verification error look.
- **Email lock:** the web app only.
- **Wallets:** the type changes among the four that are not credit; seven colors, with a default by type and sky for savings; four digits at most, none for cash; sub-labels and the line "Không tính vào ngân sách chi tiêu" stay out; daily money is every counted wallet but savings; the opening balance cannot be edited.
- **Archive:** it also turns off the automatic contribution of a goal that takes from the wallet; learned rules of quick add stop filling it; restoring turns nothing back on.
- **Adjustment:** none for a credit wallet; it can be deleted with undo and not edited, duplicated, or made into a rule.
- **Cash flow:** the months of the asset series, without transfers and adjustments.
- **Changes and trends:** the total compares with the same day last month and hides its percent when that total is zero or less; chips of Thu and Chi compare with the same days of last month, and debt with the end of last month; a line needs two points.
- **Category comparison:** the remark names the category whose spending rose the most.
- **Workspaces:** a name of 1 to 100 characters; the default wallet and categories; the creator is the owner; no rename or delete; a switch resets what belongs to the former workspace.
- **Getting started:** the default wallet counts as the first step.

## Decisions

| Run | Phase | Question | Chosen (recommended) | Alternatives | Basis |
| --- | --- | --- | --- | --- | --- |
| 1 | clarify | The unfinished run of the cleanup | Abandoned; a new run | Resume it | User; its work is committed |
| 1 | clarify | Delivery order of parts 13 and 14 | Vertical slices, each turned on in its run | All screens hidden first, then the backend | User ([ADR-061](../decisions/ADR-061-redesign-vertical-slices.md)) |
| 1 | clarify | How the part 14 spec is approved | Once, before the automatic runs | Before each run with a backend; unread | User |
| 1 | clarify | How far creating and switching workspaces goes | Create and switch only | With invitations; left for later | User |
| 1 | clarify | How a balance adjustment is stored | Two kinds, `adjustment_in` and `adjustment_out` | Rewrite the opening balance; income or expense in a reserved category | User |
| 1 | clarify | The "Tiết kiệm" wallet type | A new type `savings` | Left out of the form; a savings flag | User |
| 1 | clarify | When a wallet can be archived | Only at balance zero, with no goal in it and no unpaid debt on it | Any balance, left out of the total; any balance, still counted | User |
| 1 | clarify | The recurring rules of an archived wallet | Paused in the archive write | Paused at their next date; archiving refused | User |
| 1 | clarify | Where the chosen workspace is kept | On the device, per user | In the URL; on the server | User |
| 1 | clarify | How many workspaces a user owns | At most 5 | 10; no limit | User |
| 1 | clarify | The total-asset chart | Replaced by the cash-flow chart | Both with a switch; no cash flow | User |
| 1 | clarify | The past points of the trend lines | Computed back from transactions, snapshots, and payments | A month-end snapshot table; no debt line | User |
| 1 | clarify | What `category_up` compares with | The average of three periods, as before | Last month | User |
| 1 | clarify | How far custom categories go | Create only, from the picker | Create and edit; full management | User |
| 1 | clarify | What "Nhân bản" does | Opens the add form filled in, dated now | Copies at once with undo; copies with the old date | User |
| 1 | clarify | Sessions after a password reset | All end; the address is not marked verified | All end and it is marked verified; sessions kept | User |
| 1 | clarify | When the getting-started card shows | Until the three required steps are done | With a stored dismiss; new accounts only | User |
| 1 | clarify | Smaller values of the spec, and the program | Approved as drafted; commits on `main` | Changes to the draft; a new branch | User |
| 1 | implement | The criterion that asks the spec for a list of settled values, which the approved draft does not hold | The list stands in this record and that part of the criterion is waived | A new section in the spec | User |
| 2 | clarify | How is the name rule (unique per kind, ignoring case) enforced without a migration | In the create write, an advisory lock per workspace, then a compare with every name of the kind, children included, after trim, NFC, and lowercase | A unique index on lower(name) (a migration the spec rules out); a check without a lock (races) | Recommended by b-planner |
| 2 | clarify | How does the API answer a repeated name | 409 CONFLICT, which the form shows under the name field | 400 VALIDATION_FAILED with path name | Recommended by b-planner |
| 2 | clarify | Who may create a category | Any member of the workspace, as for wallets and transactions | The owner only (a member's transaction form would offer an action the API refuses) | Recommended by b-planner |
| 2 | clarify | Which icons may a category take | The 12 icons the web app draws today, as a shared list that the create input checks; the read schema is unchanged | Any name the icon regex allows (it would draw as a tag) | Recommended by b-planner |
| 2 | clarify | Where does Tạo danh mục mới sit | The last row of the category Select, under a line as FND-09 draws it, reached by the arrow keys like the Dùng row of Combobox, never the value | A button beside the field; a categories screen | Recommended by b-planner |
| 2 | clarify | What is the category form, which no board draws | A second FormOverlay over the open form titled Tạo danh mục mới: Tên danh mục, Biểu tượng (12 tiles), Màu (8 tint swatches in the swatch look of M-WalletForm), Hủy before Tạo danh mục; recorded in ADR-062 | Fields inside the picker layer; a page | Recommended by b-planner |
| 2 | clarify | What does the category form start with | The icon ellipsis, the tint blue, and the kind of the form that opened it | Nothing chosen until the user picks | Recommended by b-planner |
| 2 | clarify | Where does the row menu show | A 28px ⋯ button in a new last column of the table from 768px; below 768px the entries are reached through the detail | A ⋯ on phone rows too (crowds the 56px row); a button shown only on hover | Recommended by b-planner |
| 2 | clarify | Which items does the row menu hold | Sửa, Nhân bản, Tạo lịch định kỳ, then under a line Xóa giao dịch in danger, without key hints | The board's E and Del hints (no key does them and the menu does not listen); adding E and Del shortcuts (not in the spec) | Recommended by b-planner |
| 2 | clarify | How does the detail offer the two entries | A ⋯ Thao tác khác button in the detail head (beside close on the card, beside edit on a phone) with a menu of Nhân bản and Tạo lịch định kỳ; the drawn Sửa and Xóa stay | Two more buttons under Sửa and Xóa; one menu in place of the drawn buttons | Recommended by b-planner |
| 2 | clarify | Who is offered Tạo lịch định kỳ | The owner only, for income and expense, as only the owner may write rules | Every member with the API refusing; a disabled item with a note | Recommended by b-planner |
| 2 | clarify | Where does the rule form open | Over /transactions, which hosts RuleFormSheet with a draft; the toast of a created rule follows | Navigating to /transactions/recurring with the transaction in the URL | Recommended by b-planner |
| 2 | clarify | What does the rule draft hold | Kind, amount, title, category, wallet, and note of the transaction; monthly, every 1 month, on its day in the workspace time zone when 1 to 28 and otherwise empty so the form asks; starting today | The last day for 29 to 31; a start on the next such date | Recommended by b-planner |
| 2 | clarify | What does the duplicate draft hold | Kind, amount (the user's part of a split), title, category, wallets, and note; date and time now; no split; offered for transfers too | The original date; keeping the split | Recommended by b-planner |
| 2 | clarify | Which screens get the menu, and which pickers the create row | The rows and detail of /transactions, and the category pickers of the transaction form and the rule form, as the spec says | The overview's recent rows; every category picker | Recommended by b-planner |
| 2 | clarify | Which plan steps go to a b-worker | None, as the steps share the menu, draft, and form decisions | The API step as a worker step | Recommended by b-planner |
| 2 | verify | May a script take the screenshots of the runs | Yes, for every run left | This run only; no screenshots | User |
| 2 | verify | Where the focus goes when the category form closes, which the screenshot pass found lost on a phone | Back to the category field that asked | Left where the dialog library puts it | Main session: the field stays within reach of a keyboard |
| 2 | verify | The first 45-minute stop of the run, reached over a night of waiting | Continued, as approved | Ask | Standing approval |
| 2 | user | How far the program goes for now | Run 2 is finished; run 3 starts only when the user says so | Go on to the next run | User |
| 2 | review | Follow-up R1-1: a rule made from a transaction on today's day runs today and adds a second copy | Fixed in run 3: it starts tomorrow | Keep it starting today; leave it as a known limit | User |
| 2 | review | Follow-up R1-2: in a searchable `Select` with an action row, Enter on a search with no match runs the action | Deferred until a list has both | Settle it in the shared component now | Main session: no such list exists |
| 2 | review | Follow-up R1-3: the 52px at the end of a row is derived and unlisted, and the icon of Nhân bản was questioned | Deferred; the menu board draws that icon | Change the row's spacing now | Main session: read of the user's board |
| 3 | user | When the program goes on | Resumed on 2026-12-04 | Stay paused | User |
| 3 | clarify | What does the sent screen say, which must also hold for an unknown address | The callout "Nếu {email} có tài khoản FinTrack" over "Liên kết đặt lại đã được gửi tới đó, có hiệu lực trong 30 phút. Kiểm tra cả thư mục spam." | The board's "Đã gửi tới {email}", which claims a mail that an unknown address never gets | Recommended by b-planner |
| 3 | clarify | Where does "Quên mật khẩu?" sit on sign-in | A right-aligned link on its own line under the password field, 44px to touch, in the primary link look of the auth switch line | In the label row of "Mật khẩu"; under the main button | Recommended by b-planner |
| 3 | clarify | Where does the sent state live | In `/forgot-password` after a request, as sign-up shows its check-inbox state; a reload returns to the form | A route of its own carrying the address | Recommended by b-planner |
| 3 | clarify | How does the 45-second wait work | The secondary button reads "Gửi lại sau {n} giây" and is off until 0, then "Gửi lại liên kết"; each send restarts it, and a resend that goes through shows a toast | No countdown, only the server limit | Recommended by b-planner |
| 3 | clarify | What follows a successful reset | In place, the success callout "Đã đặt mật khẩu mới" over "Đăng nhập bằng mật khẩu mới.", then "Đăng nhập" in the primary button look; the session is read again | Going to `/sign-in` with a toast | Recommended by b-planner |
| 3 | clarify | What does an invalid, used, or expired link show | The error look of `/verify-email`: "Không đặt lại được mật khẩu", a danger callout, and "Gửi liên kết mới" to `/forgot-password`; also for no token and a refused token | An inline email form | Recommended by b-planner |
| 3 | clarify | How do the new screens treat a session | `/forgot-password` sends a session to the overview as sign-in does; `/reset-password` works with or without one | Both redirect; neither redirects | Recommended by b-planner |
| 3 | clarify | Which words of the Reset board change | "Sau khi đổi, mọi phiên đăng nhập sẽ kết thúc."; the hint "Ít nhất 8 ký tự."; no eye | The board's "các phiên đăng nhập khác" | Recommended by b-planner |
| 3 | clarify | Does the reset mail wait for the sender | No; a failure is logged without the link, so a known address answers as fast as an unknown one | Awaiting the send; a 500 ms floor | Recommended by b-planner |
| 3 | clarify | How is the limit of 3 a minute set | An explicit rule for `/request-password-reset` of 60 s and 3, equal to the installed default | The default rule alone | Recommended by b-planner |
| 3 | clarify | Do auth writes get adapter transactions | No: the token claim is atomic, and the order claim, end sessions, write fails safe | Transactions for every auth write | Recommended by b-planner |
| 3 | clarify | How do the email switches lock | Shown off and disabled with "Cần xác thực email"; the stored value is kept and the lock writes nothing; in-app switches work | Writing email off to the server | Recommended by b-planner |
| 3 | clarify | How does the settings resend work | A small primary "Gửi lại email xác thực" in the warning note, which adds "Xác thực để bật thông báo qua email."; toasts on success and on error; no countdown | The 45 s countdown | Recommended by b-planner |
| 3 | clarify | How does the browser suite reach an unverified signed-in user | A test-only route of the e2e API that clears the mark of one address | Unit tests only | Recommended by b-planner |
| 3 | clarify | Which client addresses do the new browser tests use | 198.51.100.201 to 198.51.100.204, which no other spec uses | Reusing an address | Recommended by b-planner |
| 3 | clarify | Where does a rule made from a transaction start | Tomorrow in the workspace time zone, fixed in run 3 | Keeping today; a known limit for later | User |
| 3 | clarify | How is the later start built | In the web only: the form opened from a transaction starts the day after the workspace's today; the monthly day stays the transaction's; the recurring page and the API are unchanged | An API rule refusing today | Recommended by b-planner |
| 3 | clarify | How are the decisions recorded | ADR-063 for the reset and the lock; ADR-064 for the later start | One ADR for both | Recommended by b-planner |
| 3 | clarify | Which plan steps go to a `b-worker` | None, as the steps share auth copy, helpers, and the e2e server | The API step as a worker step | Recommended by b-planner |
| 3 | review | Follow-up R1-1: ADR-063 does not name its two public routes | Fixed in run 4's documents step | Leave it | Main session: wording only |
| 3 | review | Follow-up R1-2: `docs/DESIGN.md` S09 names three routes outside the shell | Fixed in run 4's documents step | Leave it | Main session: wording only |
| 3 | review | Follow-up R1-3: the superseded lines of ADR-055, ADR-056, and ADR-062 are not marked | Marked in run 4's documents step | Leave them | Main session: the files were outside run 3 |
| 3 | review | Follow-up R1-4: the test of a rule on today uses day 28 after the 28th | Deferred until its test is next touched | Change it now | Main session: the case holds on other days |
| 3 | review | Follow-up R1-5: ADR-063 says that a known address answers as fast as an unknown one | Softened in run 4's documents step | Leave it | Main session: the library writes one row more |
| 4 | clarify | Which wallet is the default where a form or quick add takes the first one | The first of the workspace's order, the oldest until a reorder | The oldest stays the default | User |
| 4 | clarify | Who may create, edit, and order wallets | Any member, as wallet create and the AI provider order are today | The owner only | Recommended by b-planner |
| 4 | clarify | How is the order stored, also for existing wallets | `sort_order`, default 0; lists sort by it, then age; a new wallet goes last; a reorder writes 1 to n; no backfill | A backfill; a nullable column | Recommended by b-planner |
| 4 | clarify | How are order writes kept consistent | One advisory lock per workspace for create and reorder; the new order names every wallet once, or nothing changes | No lock | Recommended by b-planner |
| 4 | clarify | How is the color stored | A nullable name of seven colors; none takes the type's color | The type's color stored at creation | Recommended by b-planner |
| 4 | clarify | Does `POST wallets` still take a credit wallet | Yes; the form never offers credit, and an edit cannot change to or from it | Refused on create | Recommended by b-planner |
| 4 | clarify | What does an edit take | A partial body of name, type, color, last four digits, counted; the opening balance and credit limit are refused | A full replace | Recommended by b-planner |
| 4 | clarify | Which figures leave out an uncounted wallet | The total and the whole asset series, with a transfer across the line counted; Thu, Chi, and the budget unchanged | The current total only | Recommended by b-planner |
| 4 | clarify | What does the summary of `/wallets` show | Total, daily money of counted wallets but savings with a caption of their types, and savings; a phone shows the total | A fixed caption | Recommended by b-planner |
| 4 | clarify | What does `/wallets` leave out for later runs | The change column and badge, the ⋯ menu, the archived section, and balance editing | Drawn without effect | Recommended by b-planner |
| 4 | clarify | How does reordering work | By a grip alone: mouse after 8px, touch after a hold, or keyboard; a failure says so and restores | The whole row as the handle | Recommended by b-planner |
| 4 | clarify | How is a wallet edited | "Sửa" from 768px, the row on a phone; no amount block; a credit wallet's type is locked | A read-only amount block | Recommended by b-planner |
| 4 | clarify | How does an uncounted wallet show | Its row says "Không tính vào tổng tài sản" | No sign; a badge on the overview card | Recommended by b-planner |
| 4 | clarify | Where does "Thêm ví" sit | The last row of the wallet lists of the transaction and rule forms, and the overview's wallet row from 768px | The goal and debt pickers too | Recommended by b-planner |
| 4 | clarify | How is the screen turned on | `FEATURES.walletManagement` is true and "Quản lý ví" leads to `/wallets` | The flag removed | Recommended by b-planner |
| 4 | clarify | What does the overview wallet card show | The wallet's color and last four digits; "N ví" counts the counted wallets | Every wallet counted | Recommended by b-planner |
| 4 | clarify | What are the three new wallet colors | `wallet-orange`, `wallet-sky`, `wallet-pink` with the board's values in both themes | Separate Dark values | Recommended by b-planner |
| 4 | clarify | Does the goal form's new wallet offer savings | No; the type can be changed on `/wallets` | Savings in the goal form | Recommended by b-planner |
| 4 | clarify | How are the decisions recorded | ADR-065, with the screen as S10 in `docs/DESIGN.md` | One ADR per subject | Recommended by b-planner |
| 4 | clarify | Which client addresses and worker steps | 198.51.100.211 and 212; no worker steps | A reused address; a worker for the API | Recommended by b-planner |
| 4 | review | Follow-up R1-1: a comment of the rule engine still says that the default wallet is the oldest | Reworded in run 5; the phase 2 spec is outside the program's paths, and ADR-065 records that its line is superseded | Leave it | Main session: comment only |
| 4 | review | Follow-up R1-2: "Thử lại" of a refused order sends the same ids, which fails again if another member added a wallet | Fixed in run 5 | Leave it | Main session: nothing wrong is written |
| 4 | review | Follow-up R1-3: no unit test adds a wallet from the pickers of the transaction form | Rejected: `wallets-page.spec.tsx` adds from both wallet fields of a transfer | Add another test | Main session: the test exists |
| 4 | review | Follow-up R1-4: the comment of the asset series does not say that only counted wallets are in it | Reworded in run 5 | Leave it | Main session: comment only |
| 5 | clarify | How is the archived state stored | A nullable `archived_at` on `wallets`; one additive migration | A status column; a table of archived wallets | Recommended by b-planner |
| 5 | clarify | Where does the archive write live | A `WalletArchiveModule` in the wallet folder that calls the exported services of wallets, transactions, goals, and debts in one transaction | Inside `WalletService` (an import cycle); events after commit | Recommended by b-planner |
| 5 | clarify | What refuses an archive | A balance other than 0, a live goal whose wallet it is, or a card debt on it with something owed; 409 with path `balance`, `goal`, or `debt` | A goal only when it holds money | Recommended by b-planner |
| 5 | clarify | Is the last active wallet protected | No; the spec's conditions are the only ones | Refusing it | Recommended by b-planner |
| 5 | clarify | How does the dialog know the refusal and the counts | `GET wallets/:walletId/archive` gives them; the archive sends the counts shown and is refused if they changed | Counting on the client; no counts | Recommended by b-planner |
| 5 | clarify | Which rules and goals does the archive change | Running rules of the wallet are paused with `wallet_invalid`; goals with auto on from it lose their next date and keep their values | A new reason; clearing the fields | Recommended by b-planner |
| 5 | clarify | Who may archive and restore | The owner only; any member reads the preview and the archived list | Any member | Recommended by b-planner |
| 5 | clarify | How are new uses of an archived wallet refused | One check of `WalletService`, read FOR SHARE in the write, gives 400 on the wallet field; archive and restore lock the row | No lock | Recommended by b-planner |
| 5 | clarify | Which writes may keep an archived wallet | A transaction or rule edit that keeps it, an undo, and a goal edit whose auto stays off | Refusing every write that names it | Recommended by b-planner |
| 5 | clarify | What does restore do | Brings the wallet back to its place at any balance; turns nothing back on | Turning rules and goals back on | Recommended by b-planner |
| 5 | clarify | How does the API list archived wallets | `GET wallets` lists all with `archivedAt`; the order names all; quick add and the AI provider read active ones | Leaving them out of the list | Recommended by b-planner |
| 5 | clarify | Do figures change when a wallet is archived | No; cards and wallet counts leave it out | Leaving it out of the total | Recommended by b-planner |
| 5 | clarify | What do the pickers offer | Active wallets, plus the archived one that an edited item holds; no archived group | A disabled group "Đã lưu trữ" | Recommended by b-planner |
| 5 | clarify | Where is "Lưu trữ ví" offered | From 768px a ⋯ after "Sửa"; on a phone in the form "Sửa ví"; owner only | A ⋯ on phone rows | Recommended by b-planner |
| 5 | clarify | What does the archive dialog say | The words of M-WalletArchive; each count sentence only above 0; a refusal says why with "Đóng" | "Huỷ" as the board spells it | Recommended by b-planner |
| 5 | clarify | What does the archived section show | "Đã lưu trữ" with its note; rows with the month, type, balance, and "Khôi phục"; the count in the header | The board's line of paused rules and header link | Recommended by b-planner |
| 5 | clarify | How does "Thử lại" of a refused order work | The move is kept and the ids are built from the latest list, read again first | The same ids again | Recommended by b-planner |
| 5 | clarify | How are the decisions and run 4's follow-ups recorded | ADR-066, with the lines of ADR-065 marked; R1-1, R1-2, and R1-4 fixed in this run | ADR-065 amended in place | Recommended by b-planner |
| 5 | clarify | Which client addresses and worker steps | 198.51.100.213 and 214; no worker steps | A reused address; a worker for the API | Recommended by b-planner |
| 5 | review | Follow-up R1-1: a reorder can deadlock with a write that locks several wallets one by one | Fixed in run 6 | Leave it as a known limit | Main session: one request fails, nothing wrong is written |
| 5 | review | Follow-up R1-2: a schedule edit of an ended rule on an archived wallet gives it a next date | Fixed in run 6 | Leave it to the job's pause | Main session: no transaction is created |
| 5 | review | Follow-up R1-3: an amount owed can be set on an archived card, whose payment refusal names the paying wallet's field | Fixed in run 6 | Leave it | Main session: ADR-066 says the card waits for a restore |
| 6 | clarify | Where does the API take the wanted balance | An optional `balance` in `PATCH wallets/:walletId`, in one transaction under the wallet's lock | A route of its own; a module of its own | Recommended by b-planner |
| 6 | clarify | Which service writes the adjustment | `TransactionLedgerService`, which the wallet service already uses | `TransactionService` (an import cycle); the wallet module writing the table | Recommended by b-planner |
| 6 | clarify | How is an adjustment stored | Kind `adjustment_in` or `adjustment_out`, the positive difference, no category or target, "Điều chỉnh số dư", source manual | A new source | Recommended by b-planner |
| 6 | clarify | What refuses an adjustment | 400 on `balance` for a credit or archived wallet or a difference above the max of one entry; 404 across workspaces | Several rows; adjusting an archived wallet | Recommended by b-planner |
| 6 | clarify | Who may adjust a balance | Any member | The owner only | Recommended by b-planner |
| 6 | clarify | Which figures count adjustments | Balances, total assets, and the asset series; Thu, Chi, day totals, budget, category figures, and suggestions do not | Leaving them out of the series | Recommended by b-planner |
| 6 | clarify | How are edit, duplicate, and rule refused | 409 on a replace; inputs never take the kinds; the web offers none of the three | A refusal in the web only | Recommended by b-planner |
| 6 | clarify | How does the form show "Số dư hiện tại" | In "Sửa ví" of a wallet that is not credit, with the board's hint, starting at the balance or empty | A separate action | Recommended by b-planner |
| 6 | clarify | What does the form send | The balance only when changed, in the one edit | Always | Recommended by b-planner |
| 6 | clarify | How does an adjustment row look | "Điều chỉnh số dư", the scale icon on the transfer tint, "Điều chỉnh tăng" or "giảm", a signed amount in the text color | The green + of income; a new amount kind | Recommended by b-planner |
| 6 | clarify | Which actions does an adjustment offer | Delete alone, with undo | No menu on its row | Recommended by b-planner |
| 6 | clarify | Where do adjustments show in filters and counts | Under "Tất cả", a wallet filter, and the recent rows; no chip of their own | A chip "Điều chỉnh" | Recommended by b-planner |
| 6 | clarify | How is run 5's deadlock fixed | `findForWrite` takes FOR KEY SHARE, which a reorder does not wait for | A sorted lock first; a comment only | Recommended by b-planner |
| 6 | clarify | How is the restart of an ended rule fixed | A schedule edit of an unpaused rule checks the wallet with nothing kept | Leaving it to the job | Recommended by b-planner |
| 6 | clarify | How is the owed amount on an archived card fixed | A debt edit locks the card and refuses it; the payment refusal is 409 on `card` | A debt lock in the archive; the paying wallet's path | Recommended by b-planner |
| 6 | clarify | Does undo bring back a deleted adjustment as it was | Yes, as for any transaction | Refusing that undo | Recommended by b-planner |
| 6 | clarify | How are the decisions recorded | ADR-067, with marks in ADR-002, ADR-065, and ADR-066 | Amending those in place | Recommended by b-planner |
| 6 | clarify | Which client addresses and worker steps | 198.51.100.215 and 216 for the tests, 235 on for pictures; no worker steps | A reused address; a worker for the API | Recommended by b-planner |
| 6 | implement | The earlier email-lock browser test failed once: its text matched the toast and what the toast says to a screen reader | Match the toast title exactly; what it asserts is unchanged | Running it again until it passes | Main session: the match depends on timing |
| 6 | review | Follow-up R1-1: an unchanged schedule sent with a new title to an ended rule on an archived wallet was refused | Fixed in run 6: the schedule is compared with the stored one before the check | Leave it for the next run | Main session: the candidate was checked again anyway |
| 6 | review | Follow-up R1-2: the comment of the adjustment lock claimed more than the lock gives | Fixed in run 6 | Leave it | Main session |
| 6 | review | Follow-up R2-1: a request with an unreadable schedule and a bad reference may name the schedule first | Rejected: the input schema refuses such a schedule first, and the order of two errors is no contract | Keep the earlier order | Main session |
| 6 | qa | The browser suite opened the menu of one of the two adjustment rows, and AC-7 asks for both | QA FAIL; the suite opens both, then checks, review, and QA again | Accepting the unit test for the other row | Main session: AC-7 names the browser suite |
| 6 | verify | The run reached its 45 counted minutes | Continue, once | Stop and ask the user | Program rule: the first time stop of a run |
| 7 | clarify | How does the API give the cash flow | `cashFlow` in GET overview/insights: month, income, and expense for each month from the asset series' first month to the current one, oldest first, 1 to 12, as totals | A route of its own (one more read); summing transactions on the client | Recommended by b-planner |
| 7 | clarify | Which transactions count in a month's Thu and Chi | Kinds income and expense, not deleted, of every wallet, uncounted and archived too, by day in the workspace time zone; the current month runs to today, so a later-dated entry waits | Counted wallets only (ADR-065 keeps Thu and Chi whole); the whole month | Recommended by b-planner |
| 7 | clarify | Does the asset series stay in the insights answer | Yes, `assets` stays unchanged and the web stops reading it, so the series tests of runs 4 and 6 stand; dropping it is a follow-up for a later run | Dropping it now, which rewrites three earlier integration specs and several unit specs past the time stop | Recommended by b-planner |
| 7 | clarify | Where does the card live, since its file is `assets-chart.tsx` | The cash-flow card is written in place in that file, which keeps its name, so no file is deleted; unused chart helpers leave with their tests | A new file and the old one deleted (a hard stop); a new file beside a dead one | Recommended by b-planner |
| 7 | clarify | How are the bars drawn | Per month a Thu bar in `primary` and a Chi bar in `warning`, 16px wide, 4px apart, 4px round tops; past months at 55%, the current one full on a `surface-2` panel of `radius-icon-sm`, as the board | One stacked bar per month | Recommended by b-planner |
| 7 | clarify | Does the chart have an axis | A baseline with no grid or vertical axis, as F06 sets for S01; "T{n}" under each month, the current one in `text` 600 | The board's dashed grid with million labels, a scale rule the repository lacks | Recommended by b-planner |
| 7 | clarify | What stands over the bars | The board's row: "Thu {n} tháng" and "Chi {n} tháng" with 10px color keys and sums; "Tỉ lệ tiết kiệm" to one decimal, `success` from 0 up, `warning` below, hidden without income; "Tháng {m} · đến {dd/MM}" over the month's Thu and Chi in short amounts | Bars alone | Recommended by b-planner |
| 7 | clarify | Which ranges, and which comes first | "3T", "6T", "1N" in the segmented control, "6T" first as the board selects; a longer range than the history shows the months that exist; the subtitle reads "Thu và chi {n} tháng gần nhất" without the board's unit | "1N" first, as the asset chart had | Recommended by b-planner |
| 7 | clarify | How is one month read | Each month is a strip button named "Tháng {m}/{yyyy}: Thu X, Chi Y"; hover, focus, or a tap shows the floating label with the month, Thu, and Chi, as the asset chart did | Figures on the current month only | Recommended by b-planner |
| 7 | clarify | What are the empty, loading, and error states | Loading and error as the card has them, with "Đang tải biểu đồ dòng tiền"; when every shown month has no income and no spending, "Chưa có khoản thu hay chi nào." replaces the plot and the range control stays | Bars of zero height | Recommended by b-planner |
| 7 | clarify | Where does the chart show | From 768px in the main column where the asset chart stood; a phone draws none, as before and as S01-Overview-Mobile | A phone chart that no board draws | Recommended by b-planner |
| 7 | clarify | How does the API give the category comparison | Each spending category gains `previous`, its spending with its children over the same days of last month, 0 when none; amounts, the previous total, and income categories stay | A list of last month's categories; a remark computed in the API | Recommended by b-planner |
| 7 | clarify | Which category does the remark name | Of the categories with spending in last month's same days that rose by 1% or more, the one with the largest rise in VND, ties by name; the percent rounded down; else no remark | The largest percent, where a small base wins; naming a new category by its amount | Recommended by b-planner |
| 7 | clarify | How does the remark look | Under the rows, a `surface-2` panel of `radius-icon`: a 14px arrow up-right in `warning`, then "{name} tăng {p}% so với cùng kỳ T{m}" in `text-caption` `text-2` with the name in 600; also in the phone's opened row | A change badge on each row, which no board draws | Recommended by b-planner |
| 7 | clarify | What stays of the block and of `category_up` | The badge of the total's change against the same days of last month stays; "Chi tiết" stays hidden; `category_up` keeps the three-period average, as the user chose in run 1 | Dropping the badge, which the board does not draw (ADR-048 built it) | Recommended by b-planner |
| 7 | clarify | How are the decisions recorded | ADR-068; marks on the chart lines of ADR-039, the cash-flow row and the hidden comparison of ADR-048, and the chart line of ADR-067; DESIGN.md F06 and S01; AGENTS.md | Amending those ADRs in place | Recommended by b-planner |
| 7 | clarify | Which tests, client addresses, and worker steps | New cases in `overview-insights.int-spec.ts`; `overview.spec.ts` reworked where it checked the asset chart, on its own addresses; 198.51.100.217 on stays free for new specs and 239 on for pictures; no worker steps | A new browser spec; a worker step | Recommended by b-planner |
| 7 | review | Follow-up R1-1: ADR-065, ADR-043, and the phase 3 spec still describe the chart of total assets as drawn | Fixed in run 8: the lines of ADR-065 and ADR-043 are marked; the implemented phase 3 spec is left | Marking every older mention | Main session: no criterion names them |
| 7 | review | Follow-up R1-2: the line of the current month takes its month from the API and its day from the device | Fixed in run 8 | Leave it | Main session: gone at the next read |
| 8 | clarify | Where do the new figures travel | `GET overview/insights` gains `changes` (the total and each wallet), `income.previousTotal`, and `trends` (debt, budget); the lines of Thu and Chi read the last six `cashFlow` months | `GET /overview`, whose fixture is in seven web test files; new routes, which are more reads | Recommended by b-planner |
| 8 | clarify | How is the change of the total computed | Counted wallets now against their balances at the end of the same day last month, from flows before the day after; opening balances count from the start, as in the asset series; none when the workspace began after that day | Dropping later openings | Recommended by b-planner |
| 8 | clarify | How is the percent of the total written | The change over the earlier total to one decimal, toward zero, in integers, as "2,5%"; hidden when the earlier total is 0 or less; the API sends the day, the earlier total, and the amount | A percent computed in the API; floating point | Recommended by b-planner |
| 8 | clarify | How does the change of the total show | As the boards: a pill with an arrow and the percent (`success-soft` from 0 up, plain below; `band-good` in the band), then "+6.150.000 ₫ so với 01/11" in `text-muted`; no pill without a percent; nothing without a change; the pill of the month's net goes | The month's net as a fallback | Recommended by b-planner |
| 8 | clarify | Where else does the total change show | In the phone band of the overview, and on the total card of `/wallets`, where a phone shows the pill and "so với dd/MM" without the amount, as S08-Wallets-Mobile | The overview only; ADR-065 left `/wallets` to this run | Recommended by b-planner |
| 8 | clarify | How is a wallet's change computed and shown | Its balance now less that at the start of day 1, for every wallet, uncounted too; "+12,4 tr tháng này" in short amounts at the end of each overview card's digits line, and a "Thay đổi" column on `/wallets` from 1024px, under the balance below | Counted wallets only | Recommended by b-planner |
| 8 | clarify | What tones and states does a wallet change take | On a card, `on-wallet` text; on a row `success` above 0, `text-2` below (`text-muted` on a phone), `text-muted` at 0; nothing while the insights load or after they fail; the archived list is unchanged | A placeholder or an error on each card and row | Recommended by b-planner |
| 8 | clarify | How is the past of what is owed computed | Each month end of the last six, none before the workspace, sums the live debts made by then: what was owed at the start less a card wallet's balance then, or less a loan's live payments to then, never below 0, as ADR-037 counts; the last point is what is owed now | Payments alone for a card, which loses its charges | Recommended by b-planner |
| 8 | clarify | Which budget periods give points | The open period live and up to five before it that began on or after the workspace's first day, each as `GET budget` gives it, a closed one from its snapshot; none without a plan; left is income less spent, at least 0, as the card | Skipping a period in its grace | Recommended by b-planner |
| 8 | clarify | How do the chips of Thu and Chi read | The totals against the same days of last month: an arrow with the percent toward zero, then "so với T{m}"; under 1% "Gần bằng T{m}"; hidden when the earlier total is 0; Thu up and Chi down in `success`, else plain | A red rise of spending | Recommended by b-planner |
| 8 | clarify | How does the chip of debt read | The last debt point less the one before, in short amounts, an arrow down in `success` or up in plain, then "so với T{m}"; "Không đổi" at 0; hidden with fewer than two points; the budget card keeps its pace badge and gets no chip, as the board | A percent of debt | Recommended by b-planner |
| 8 | clarify | What do the chips replace on Thu and Chi | When shown, the chip of Thu replaces the income sources, and that of Chi the share of income and the days left; without a chip the card keeps its line | Both lines, which wrap beside the trend line; the board's "42% thu nhập" on Chi, where the spec asks for a comparison | Recommended by b-planner |
| 8 | clarify | How are the trend lines drawn | From 768px a 76 by 30 drawing at the right of the figure: even points scaled from the lowest to the highest, flat in the middle when equal, its area at 10%, a 1.75 stroke, a 2.75 end dot on `surface`; Thu in `success`, the others in `primary`; none under two points or on a phone | Lines on phones | Recommended by b-planner |
| 8 | clarify | Does the debt card draw anything without a live debt | No line and no chip while there is no debt, as every point would be 0 | A flat line at 0 | Recommended by b-planner |
| 8 | clarify | How is run 7's follow-up R1-2 closed | The cash-flow line keeps the device's day inside the API's month, its first or last day | Reading the day from the API, a new field for a moment past midnight | Recommended by b-planner |
| 8 | clarify | How are the decisions and R1-1 recorded | ADR-069, with marks in ADR-065, ADR-043, ADR-048, and ADR-039; DESIGN.md F03, F06, S01, and S10; AGENTS.md; the phase 3 spec left | Amending those ADRs in place | Recommended by b-planner |
| 8 | clarify | Which tests, client addresses, and worker steps | New cases in `overview-insights.int-spec.ts`; `overview.spec.ts` on 198.51.100.217 and 218 with an injected total change; pictures on 249 to 254; no worker step | A new spec file | Recommended by b-planner |
| 9 | user | How run 9 is approved | A new full run, approved by the user on 2026-12-08, as the chain of run 8 was no longer in the checkout | Resume the chain | User |
| 9 | clarify | Where the switcher is reachable | The sidebar box opens a menu, and the account menu lists the same workspaces, for the rail and a phone | The sidebar only; a tile in the phone header | User |
| 9 | clarify | How a switch resets | The shell remounts its content and a toast stack of its own, keyed by the switch count; a goal or debt goes to its list; `tx` and `provider` are dropped | A reset in each module; a reload | User |
| 9 | clarify | What follows a create | The new workspace becomes current at once, with a toast | Staying where one was | User |
| 9 | clarify | What a usable choice is | A stored id that the user's list has; else the personal one; other tabs follow after a reload | Following other tabs live | Recommended by b-planner, taken by the user |
| 9 | clarify | How the personal workspace is known | The API adds `personal` to each summary, optional on the web | The oldest workspace | Recommended by b-planner, taken by the user |
| 9 | clarify | Where the limit of 5 holds | In the create: a lock per user, a count of owned rows, 409 | A trigger; a count without a lock | Recommended by b-planner, taken by the user |
| 9 | clarify | Whether names may repeat | Yes | Unique per owner | Recommended by b-planner, taken by the user |
| 9 | clarify | Which tests and client addresses | `workspaces.int-spec.ts` on 198.19.7; `workspaces.spec.ts` on 203.0.113.1; no worker step | Cases in `shell.spec.ts` | Recommended by b-planner, taken by the user |
| 9 | clarify | How the decisions are recorded | ADR-082, which departs from the rule that a new route sits behind the guard; marks in ADR-012, ADR-013, and ADR-047; DESIGN.md; AGENTS.md | Amending ADR-012 alone | Recommended by b-planner, taken by the user |
| 10 | user | How run 10 is approved | A new full run, approved by the user on 2026-12-08 | Resume the chain | User |
| 10 | clarify | How the step of a first transaction is read | A guarded `GET overview/getting-started` answering `transaction`, one select with `limit 1` | Inferring it on the client; a field on `/overview` | User |
| 10 | clarify | What counts as done | A wallet not archived; any live transaction, adjustments included; a plan, draft or active; a provider that is on | Stricter; looser | User |
| 10 | clarify | Where the card stands and how it looks | A full-width block card at the top from 768px and after the wallet cards on a phone; four rows, two to a row from 1024px | The main column; a stepper on `primary-soft` | User |
| 10 | clarify | What shows while a read runs or fails | Nothing: the card waits for its four reads | A placeholder and an error block | Recommended by b-planner, taken by the user |
| 10 | clarify | Which tests and client addresses | `getting-started.int-spec.ts` on 198.19.8; `getting-started.spec.ts` on 198.51.100.219 and 220; pictures from the e2e servers | Cases in `overview.spec.ts` | Recommended by b-planner, taken by the user |
| 10 | clarify | How the program is closed | ADR-083; the spec, this record, and `ui-redesign.md` implemented; a closing line in `ui-redesign-remaining-runs.md`; AGENTS.md | Only the spec and this record | Recommended by b-planner, taken by the user |
