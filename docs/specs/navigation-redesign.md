# Navigation redesign

Status: implemented

## Goal

Make the navigation of the app shell (F07) follow what the person is doing, with one place for each screen, so that every width reaches every screen in the same way. The decision is [ADR-084](../decisions/ADR-084-navigation-by-task.md). On 2026-12-08 the user chose the grouping by task, the phone tabs "Kế hoạch" and "Tài khoản", search and the bell at the top of the sidebar, and this spec before any code; the same day they approved it as proposed, which settled its two open questions as written below. The [navigation program](navigation-program.md) built it in three runs on 2026-12-08; its Decisions table records the choices the spec left open.

## Problems found

Read from the code on 2026-12-08 (commit `ac26dcc`):

1. **Grouped by kind of data, not by task.** "Tài chính" holds six peers that mix daily use, planning, and rules (`apps/web/src/shell/nav-items.ts`, `FINANCE_ITEMS`).
2. **"Định kỳ" has three homes.** It is a top-level entry of the sidebar, but its path is `/transactions/recurring`, it is a sub-page reached from a button of "Giao dịch" on a phone, and the phone bar marks "Giao dịch" while it is open (`shell/app-shell.tsx`, `section`).
3. **Settings are split.** The sidebar group "Cài đặt" holds the AI providers and the notification settings. "Cài đặt" in the account menu opens the AI providers (`shell/account-menu.tsx`). "Quản lý ví" is in the account menu, and on the wallets the sidebar marks "Tổng quan" (`app-shell.tsx`, `current`). There is no `/settings` page.
4. **The rail has no way to the settings** other than the account menu, and the notification settings are reached only from the notification list, the budget, or a debt.
5. **A phone hides "Nợ"** behind a switch inside "Mục tiêu" (`goals/section-switch.tsx`), and reaches the wallets and the settings only through the avatar of the overview band.
6. **The bell is in different places.** From 768px only the overview has it (DESIGN.md F07, "Bell"); on a phone every main screen has it. Each wide header also repeats the search field.
7. **The command palette knows three screens** under "Màn hình": Tổng quan, Giao dịch, and Nhà cung cấp AI (`shell/command-palette.tsx`, `SCREENS`).

## Requirements

### Destinations and where each is current

| Destination | Path | Sidebar and rail entry | Phone tab |
| --- | --- | --- | --- |
| Tổng quan | `/` | Tổng quan | Tổng quan |
| Giao dịch, tab "Giao dịch" | `/transactions` | Giao dịch | Giao dịch |
| Giao dịch, tab "Định kỳ" | `/transactions/recurring` | Giao dịch | Giao dịch |
| Ví | `/wallets` | Ví | Tài khoản |
| Ngân sách | `/budget` | Ngân sách | Kế hoạch |
| Mục tiêu, one goal | `/goals`, `/goals/$goalId` | Mục tiêu | Kế hoạch |
| Nợ, one debt | `/debts`, `/debts/$debtId` | Nợ | Kế hoạch |
| Cài đặt (new) | `/settings` | Cài đặt | Tài khoản |
| Nhà cung cấp AI | `/settings/ai-providers` | Cài đặt | Tài khoản |
| Cài đặt thông báo | `/settings/notifications` | Cài đặt | Tài khoản |
| Tài khoản (new, phone) | `/account` | none | Tài khoản |

No path changes except the two new ones. Exactly one entry is current on each screen, and it is the one in this table.

### Sidebar (from 1280px)

From the top:

1. The logo row and the workspace box, unchanged.
2. **Search and the bell**, one row: a button that looks like a search field, "Tìm kiếm" in `text-muted` with a 16px `Search` icon and the key hint of the palette ("⌘K" or "Ctrl K" by device, [ADR-027](../decisions/ADR-027-toast-placement-and-key-hints.md)), and beside it the bell of F07, a 36px stroked square with the 7px `warning` dot while anything is unread. The button opens the command palette; the bell opens the notification list.
3. **The daily entries**, without a heading: Tổng quan (`LayoutGrid`), Giao dịch (`ArrowLeftRight`), Ví (`Wallet`). Ví shows while `FEATURES.walletManagement` is on.
4. **"Kế hoạch"** under a `text-overline` heading: Ngân sách (`PieChart`), Mục tiêu (`Target`), Nợ (`CreditCard`).
5. Space.
6. At the foot, over a line: **Cài đặt** (`Settings`) as an entry of the same look, then the user block that opens the account menu.

The group "Cài đặt" with its two entries and the theme row at the foot are removed. Entry sizes, colors, and the current state stay as F07 has them.

### Rail (768 to 1279px, or folded)

The logo, the button that opens the sidebar where there is room, the search icon and the bell as 44 by 40px icon buttons, a line, Tổng quan, Giao dịch, Ví, a line, Ngân sách, Mục tiêu, Nợ, space, Cài đặt, and the avatar. Every icon has its name as its accessible name and title.

### Account menu (from 768px)

The workspaces and "Tạo không gian mới" as now, then "Cài đặt", which opens `/settings`, the setting "Giao diện", and "Đăng xuất". "Quản lý ví" is removed: the wallets have their entry.

### Phone bar (below 768px)

Tổng quan · Giao dịch · the add button · **Kế hoạch** (`ClipboardList`) · **Tài khoản** (`CircleUser`). The add button, sizes, and colors stay as F07 has them.

- **Kế hoạch** opens the plan screen last opened in this session (Ngân sách, Mục tiêu, or Nợ), or Ngân sách. Each of the three shows, below its phone header, a switch of three links "Ngân sách", "Mục tiêu", "Nợ" in the look of the present goals and debts switch, which it replaces.
- **Tài khoản** opens `/account` (below).

### Giao dịch and Định kỳ as tabs

At every width, `/transactions` and `/transactions/recurring` show under their header the same link tabs "Giao dịch" and "Định kỳ", in the look of the plan switch. The button "Định kỳ" of the transactions header and the back button of the rule screen go. On a phone the rule screen is no longer a sub-page: it has the bottom bar.

### The page "Cài đặt" (`/settings`)

A list of rows over lines, each at least 56px with a 36px `primary-soft` icon box, its title in `text-body` 600, its line in `text-caption` `text-muted`, and a chevron:

- "Nhà cung cấp AI": "Kết nối mô hình để nhập nhanh bằng câu tự nhiên." Leads to `/settings/ai-providers`.
- "Thông báo": "Cảnh báo ngân sách, nhắc hạn trả nợ và email." Leads to `/settings/notifications`.
- "Giao diện": the setting "Sáng", "Tối", "Hệ thống" in the row itself, while `FEATURES.themeChoice` is on.

On a phone it is a sub-page with a back button to `/account`; the AI providers and the notification settings keep their own header, and their back button leads to `/settings` when there is no history to go back to.

### The page "Tài khoản" (`/account`, phone)

A sub-page reached by the tab, with the bottom bar:

- The account: a 40px avatar, name, email.
- "Không gian": the workspaces with the current one marked, and "Tạo không gian mới" with its limit, the same items and rules as the switcher ([ADR-082](../decisions/ADR-082-redesign-workspaces.md)).
- Rows of the look of `/settings`: "Ví" (while `walletManagement` is on) and "Cài đặt".
- "Đăng xuất" at the end, over a line.

From 768px no entry leads to it; opened there, it shows the same page and the sidebar marks no entry.

### Search and the bell in the screens

- From 768px, the screen headers no longer hold the search field that opens the palette (`shell/search-field.tsx`, today in the overview, transactions, rules, budget, goals and one goal, debts and one debt, AI providers, and notification settings) or the bell: the sidebar and the rail hold them on every screen. The search field inside the list card of "Giao dịch", which opens the palette ([ADR-049](../decisions/ADR-049-redesign-transactions.md)), stays.
- Below 768px nothing changes: the main screens keep search and the bell in their headers, and the avatar of the overview band still opens the account menu.

### Command palette

"Màn hình" lists every destination of the table except one goal, one debt, and `/account`: Tổng quan, Giao dịch, Định kỳ, Ví, Ngân sách, Mục tiêu, Nợ, Cài đặt, Nhà cung cấp AI, Cài đặt thông báo. Matching ignores Vietnamese marks, as now. The shortcut "G" then "T" stays; no other shortcut is added.

### Docs

The run that builds this updates F07 and "Layout" in `docs/DESIGN.md`, the S03 header, the S05 and S06 switch, and the S10 entry, and marks the superseded parts of ADR-047, ADR-048, ADR-050, ADR-052, ADR-053, ADR-055, and ADR-065.

## Acceptance criteria

- AC-1: WHEN any destination of the table is open at 1280px, 1024px, and 390px THEN exactly the entry or tab of the table is marked current (`aria-current="page"`), and no other. Evidence: automated, `apps/web/src/shell/app-shell.spec.tsx`; browser, `apps/e2e/tests/shell.spec.ts`.
- AC-2: WHEN the sidebar is open THEN it shows, in order, the search button, the bell, Tổng quan, Giao dịch, Ví, the heading "Kế hoạch", Ngân sách, Mục tiêu, Nợ, and at the foot Cài đặt and the user block, and no group "Cài đặt" and no theme row. Evidence: automated, `app-shell.spec.tsx`.
- AC-3: WHEN the rail shows THEN it reaches search, the bell, all seven entries, and the avatar. Evidence: automated, `app-shell.spec.tsx`.
- AC-4: WHEN the search button or the bell of the sidebar or the rail is pressed on any screen from 768px THEN the palette or the notification list opens, and no screen header from 768px holds a search field that opens the palette or a bell. Evidence: automated, `app-shell.spec.tsx` and the header cases of the spec file of each screen that imports `SearchField` or `BellButton` today, found with `rg`.
- AC-5: WHEN a phone opens "Kế hoạch" THEN the last plan screen of the session opens, or Ngân sách; the switch reaches the other two. Evidence: automated, `app-shell.spec.tsx`; browser, `shell.spec.ts`.
- AC-6: WHEN a phone opens "Tài khoản" THEN `/account` shows the account, the workspaces with "Tạo không gian mới", "Ví", "Cài đặt", and "Đăng xuất", and each works as in the account menu. Evidence: automated, a new `apps/web/src/settings/account-page.spec.tsx`; browser, `workspaces.spec.ts`.
- AC-7: WHEN `/settings` opens THEN it lists "Nhà cung cấp AI", "Thông báo", and "Giao diện"; the first two lead to their screens and the theme choice applies at once. Evidence: automated, a new `apps/web/src/settings/settings-page.spec.tsx`; browser, `theme.spec.ts`.
- AC-8: WHEN "Giao dịch" or "Định kỳ" is open THEN the two tabs show and switch between the two paths; on a phone the rule screen has the bottom bar and no back button. Evidence: automated, `transactions-page.spec.tsx` and `recurring-rules-page.spec.tsx`; browser, `recurring-rules.spec.ts`.
- AC-9: WHEN the palette is opened with no text THEN "Màn hình" lists the ten screens of the requirement, and typing "dinh ky" or "vi" finds "Định kỳ" or "Ví". Evidence: automated, the palette cases of `app-shell.spec.tsx`.
- AC-10: WHEN the account menu opens from 768px THEN "Cài đặt" opens `/settings` and "Quản lý ví" is not in it. Evidence: automated, `settings-entry.spec.tsx`.
- AC-11: WHEN the workspace switches on `/settings`, `/account`, or the rule screen THEN the place stays, as `placeAfterSwitch` keeps other lists. Evidence: automated, `app-shell.spec.tsx`.
- AC-12: the repository checks pass: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm test:e2e` with the dev database. Evidence: automated, those commands.

The browser tests that use the old entries and need their steps updated: `ai-providers.spec.ts`, `notifications.spec.ts`, `overview.spec.ts`, `recurring-rules.spec.ts`, `shell.spec.ts`, `theme.spec.ts`, `wallets.spec.ts`, `workspaces.spec.ts`, and any other that `rg` finds on "Quản lý ví", "Điều hướng", or the removed header buttons.

## Out of scope

- New paths for existing screens, or a settings layout with its own side navigation.
- A screen to manage categories, members, or the account's profile and password.
- Counts beside entries, more palette shortcuts, and reordering entries by the person.
- Any backend change: the new pages read only what the client already keeps.

## Decisions on the open questions

Settled on 2026-12-08 by the user's approval of the proposal:

1. The theme choice leaves the sidebar foot; it stays in the account menu and on `/settings`.
2. "Kế hoạch" remembers the last plan screen for the session only, not on the device.
