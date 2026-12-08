# Navigation redesign: automatic runs

Status: implemented

The record of the program `navigation-program`. It grants no approval of its own.

## Goal

Build the approved [navigation spec](navigation-redesign.md) ([ADR-084](../decisions/ADR-084-navigation-by-task.md)) in three runs, as the user chose on 2026-12-08: the spec has twelve criteria, more than one run holds.

## Runs

| Order | Run | What | Spec criteria |
| --- | --- | --- | --- |
| 1 | `nav-desktop-shell` | From 768px: the sidebar and rail entries and groups, the current entry of each path, the account menu, the page `/settings`, the back of the two settings screens, the ten screens of the palette, and this record | AC-1 and AC-11 from 768px, AC-2 without search and the bell, AC-3, AC-7, AC-9, AC-10 |
| 2 | `nav-search-bell` | Search and the bell at the top of the sidebar and the rail; the search field and the bell leave the wide screen headers | AC-2, AC-3, AC-4 |
| 3 | `nav-phone-and-docs` | The phone bar with Kế hoạch and Tài khoản, the plan switch, `/account`, the tabs Giao dịch and Định kỳ, `docs/DESIGN.md` and the superseded ADRs, the spec marked implemented | AC-1 and AC-11 below 768px, AC-5, AC-6, AC-8, AC-12 |

## Outcome

The three runs were built and committed on `main` on 2026-12-08: run 1 in `580cbf4`, run 2 in `c3ff4cc`, and run 3 in the commit that marks this record implemented. Nothing was pushed. After the program, the run `nav-followups` of the same day closed two of its follow-ups: run 3 R1-1, the empty tinted icon boxes of the workspaces on `/account`, and D26, the phone back of `/wallets`, which now goes back, else to "Tài khoản". The run `nav-cleanup` of the same day closed the other three, and no follow-up is open:

- R1-1, fixed: with ten screens, the selected row of the palette could scroll out of view in a low window. The option the keys select, the preview included, now scrolls into view.
- R1-2, closed as unreachable: while `FEATURES.walletManagement` is off, `/wallets` marks no entry, but the flag is on in the build.
- R1-3, closed as not real: spec AC-6 is about `/account` and names no file for "G" then "T". AC-9 names the palette cases of `app-shell.spec.tsx`, which exist, and `quick-add.spec.tsx` tests "G" then "T".

## Standing approval

Given by the user on 2026-12-08, in the approval round of run 1.

- **Commits:** on the current branch, `main`, after the checks, the review when one is due, and the acceptance of each run. Nothing is pushed: a push to `main` deploys production.
- **Paths a later run may change:** `apps/web/src/**`, `apps/e2e/tests/**`, `docs/DESIGN.md`, `docs/decisions/**`, `docs/specs/navigation-redesign.md`, `docs/specs/navigation-program.md`, `AGENTS.md`.
- **A run stops and asks before:** a push or pull request; a path outside the list, a protected path, or a likely-secret file; a new dependency or a lockfile change; a run outside the table, or one that has to be split; a change to an approved acceptance criterion, or to behavior of an earlier run that the answers do not cover; a refusal to chain a run to the one before; a question without one recommended answer, or one that is the user's; a tree with changes, or `main` behind or diverged from `origin`; any time stop; three failed checks, three reviews that need fixes, three failed acceptances, or a blocked acceptance.
- **Criteria:** the acceptance criteria of runs 2 and 3 are approved without being read first.

## Decisions

| Run | Phase | Question | Chosen (recommended) | Alternatives | Basis |
| --- | --- | --- | --- | --- | --- |
| 1 | clarify | How the spec is delivered | Three runs, the later two automatic on recommended choices | Three runs each approved; one run | User |
| 1 | clarify | Commits | Yes, on `main`, never pushed | A new branch; no commit | User |
| 1 | clarify | D1: the phone back of `/settings` before `/account` exists | To `/`, the overview whose avatar opens the account menu; run 3 makes it `/account` | Back in history, else `/` | User |
| 1 | clarify | D2: "Quản lý ví" in the account menu | Gone from 768px, where the sidebar has Ví; kept on a phone until run 3 | Gone at every width, leaving a phone only the getting-started card | User |
| 1 | clarify | D3: the wide header of `/settings` | "Cài đặt", the search field, and below 1024px "Thêm giao dịch", as the other settings screens; run 2 removes the search field with the rest | No search field from the start | b-planner |
| 1 | clarify | D4: icons of the rows of `/settings` | `Cpu` and `Bell`, those of the removed sidebar entries, and `SunMoon` for Giao diện, which has no line and no chevron | - | b-planner |
| 1 | clarify | D5: Ví in the palette | Hidden while `FEATURES.walletManagement` is off, as the sidebar entry | - | b-planner |
| 1 | clarify | D6: lines of the rail | Drawn now; run 2 puts search and the bell above the first | - | b-planner |
| 1 | clarify | D7: `docs/DESIGN.md` F07 | Unchanged until run 3, which updates it for the whole program; an accepted gap against ADR-084's "with the build" | - | b-planner |
| 1 | clarify | D8: the row Giao diện of `/settings` | Shown only while `FEATURES.themeChoice` is on | - | b-planner |
| 1 | verify | Two unit test files outside the run's scope (`provider-form.spec.tsx`, `quick-add.spec.tsx`) test the old menu and palette | Added to the scope, tests updated; spec and criteria unchanged | Stop the run | User |
| 1 | verify | The approval again refused a tree holding the run's own work | Stashed, approved on the clean tree, restored at once | Approve without commit, which breaks the chain | User |
| 2 | clarify | D9: the field "Tìm kiếm" of the transactions list card, which opens the palette ([ADR-049](../decisions/ADR-049-redesign-transactions.md)) where the spec says it filters the rows | Kept as it is; run 3 corrects the spec's words | Remove it; make it filter the rows | b-planner |
| 2 | clarify | D10: where search and the bell stand in the side | In the aside between the workspace box (rail: the logo and the expand button) and the landmark "Điều hướng", outside it | Inside the landmark | b-planner |
| 2 | clarify | D11: sizes of the sidebar row | The bell 36px, as the spec says; search fills the rest of the row at 36px high, in the look of the search field | A 38px search beside a 36px bell; a 38px bell | b-planner |
| 2 | clarify | D12: look and names of the rail search and bell | The look of the rail entries (44 by 40px, `radius-control`, `text-2`, 19px icon); the name as label and title, the bell's with the unread count; no key hint | Stroked squares; a title without the count | b-planner |
| 2 | clarify | D13: how the side reaches the shell's actions | `ShellContext` wraps the sidebar as well as the screen | Props on `Sidebar` | b-planner |
| 2 | clarify | D14: one bell for every place | `BellButton` takes a `look` (header, band, sidebar, rail) in place of `band` | A separate bell for the side | b-planner |
| 2 | clarify | D15: the wide transactions header in an empty or failed month | No longer takes the search field; its `listed` prop goes | Keep moving it into the header | b-planner |
| 2 | clarify | D16: `docs/DESIGN.md` F07 and the header texts that still name search and the bell | Unchanged until run 3, as D7 | Update them now | b-planner |
| 3 | clarify | D17: where "Kế hoạch" keeps the last plan screen | State of the shell, outside what a switch of workspace remounts; a goal or a debt counts as its list; nothing stored | A module variable; `sessionStorage` | b-planner |
| 3 | clarify | D18: one look for the plan switch and the transaction tabs | `LinkTabs` in `shell/link-tabs.tsx`, the pill look of the old switch; `goals/section-switch.tsx` becomes `PlanSwitch`, kept and not deleted | Two copies of the look; deleting the file | b-planner |
| 3 | clarify | D19: names of the switch and the tabs | "Ngân sách", "Mục tiêu", "Nợ" in a navigation "Kế hoạch"; "Giao dịch", "Định kỳ" in a navigation "Giao dịch" | Keeping "Mục tiêu & quỹ"; new names | b-planner |
| 3 | clarify | D20: where the switch and the tabs stand | Right under the header: the plan switch on a phone (on the budget before the method switch); the tabs at every width (on a phone before the month row) | Inside the month row; above the header | b-planner |
| 3 | clarify | D21: headers of the rule screen | A phone keeps the 17px title and add, without back, search, or bell; from 768px the breadcrumb stays | A 24px header with search and bell; no breadcrumb | b-planner |
| 3 | clarify | D22: header of `/account` | On a phone the 17px title alone; from 768px `text-h1` and below 1024px "Thêm giao dịch", as `/settings` | A back button; search and bell | b-planner |
| 3 | clarify | D23: content of `/account` | A card with a 40px avatar, name, email; "Không gian" over 56px rows of the switcher's items; "Ví" and "Cài đặt" in the rows of `/settings`; "Đăng xuất" last over a line, one sign-out shared with the menu | The menu inline; new lines | b-planner |
| 3 | clarify | D24: run 1 D2, "Quản lý ví" in the account menu | Gone at every width; a phone reaches the wallets by Tài khoản, Ví; the overview keeps its link | Keep it on a phone | b-planner |
| 3 | clarify | D25: R1-4, the icon of "Cài đặt" in the account menu | `Settings`, as the side, the palette, and `/account` | `SlidersHorizontal` everywhere | b-planner |
| 3 | clarify | D26: the phone back of `/wallets` | Unchanged, to the overview; the spec says nothing of it; a follow-up | Back in history, else `/account` | b-planner |
| 3 | clarify | D27: R1-1 (palette scroll) and R1-2 (`/wallets` with the flag off) | Out of scope, left open | Fix them here | b-planner |
| 3 | clarify | D28: where DESIGN.md describes `/settings` and `/account`, and which ADRs are marked | Both in S07; Status lines of ADR-035, ADR-047 to ADR-055, and ADR-065 | `/account` in F07; only the seven the spec names | b-planner |
| 3 | clarify | D29: run 2 D9 and this record | The spec says the list-card field opens the palette; the spec, ADR-084, AGENTS.md, and this record say implemented | Leave this record draft | b-planner |
| 3 | clarify | D30: where `/account` lives in the code | `apps/web/src/settings`, beside `/settings`, whose rows it shares; the run stays within 15 scope paths, and the spec's evidence path follows | Its own folder `apps/web/src/account`, which needs a split | Main session |
| follow-up | clarify | Run 3 R1-1: the workspaces that are not current on `/account` showed an empty tinted box | Each shows its initial on a `surface-2` box; the current one keeps `Check` on `primary-soft` | Hide the box; one neutral box for all | User |
| follow-up | clarify | D26: the phone back of `/wallets` | Back in history, else "Tài khoản", as the settings pages go back, else "Cài đặt" | Keep the overview | User |
| cleanup | clarify | R1-1: the palette row out of view | A ref on the selected option scrolls it into view, as Select and Combobox do, in the palette's own file | Export `keepInView` from `@fintrack/ui` | b-planner |
| cleanup | clarify | R1-2: `/wallets` with the flag off | Closed as unreachable while the flag is on in the build | Mark an entry; retire the flag | User |
| cleanup | clarify | R1-3: the test file of AC-6 | Closed as not real | Edit the spec | b-planner |
