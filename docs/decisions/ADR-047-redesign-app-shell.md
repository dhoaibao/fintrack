# ADR-047: Redesign of the app shell

- Status: Accepted; [ADR-048](ADR-048-redesign-overview.md) takes the row from `/`, [ADR-049](ADR-049-redesign-transactions.md) from `/transactions`, [ADR-050](ADR-050-redesign-recurring.md) from the recurring rules, [ADR-051](ADR-051-redesign-budget.md) from `/budget`, [ADR-052](ADR-052-redesign-goals.md) from the goals and one goal, [ADR-053](ADR-053-redesign-debts.md) from the debts and one debt, [ADR-054](ADR-054-redesign-ai.md) from the AI providers, and [ADR-055](ADR-055-redesign-notifications.md) from the notification settings, the last screen with it. [ADR-059](ADR-059-redesign-theme-choice.md) opens the theme choice and makes the account menu a popover of buttons from 768px. [ADR-084](ADR-084-navigation-by-task.md) replaces the groups of the sidebar, the entries of the rail, the four phone tabs, "Cài đặt" of the account menu leading to the AI providers, and the bell of the overview only from 768px.
- Date: 2026-12-02
- Supersedes: the width from which the command palette and its shortcuts exist, and the top bar, in [ADR-018](ADR-018-command-palette.md#screens-and-shortcuts); the places of the bell in [ADR-038](ADR-038-notifications.md).

## Context

Part 3 of the [redesign](../specs/ui-redesign.md) builds the shell: a sidebar, a rail, a phone bar, the account menu, and the command palette. The screens inside it are rebuilt only in the parts that follow. The boards draw parts that have no backend, draw some things in two ways, and put search and the bell inside the header of each screen. On 2026-12-02 the user decided the questions below and approved that the remaining screen parts run one after another on recommended choices ([record](../specs/ui-redesign-runs.md)).

## Decision

### The shell

| Width | Shell |
| --- | --- |
| From 1280px | Sidebar of 248px: logo with a button that folds it, the workspace, "Tài chính" and "Cài đặt", and the user block that opens the account menu |
| 768 to 1279px | Rail of 72px: logo, the six entries of "Tài chính" as icons with names, and the avatar |
| Below 768px | Bottom bar of four tabs around a raised add button |

- The folded sidebar is the rail with a button that opens it again. The device keeps the choice.
- The workspace is a label with its real name and initial, without the chevron: switching and creating are part 13 (superseded by [ADR-082](ADR-082-redesign-workspaces.md), which makes it the switcher).
- No count stands beside "Nợ": no board says what it counts.
- "Đăng xuất" and "Cài đặt" (the AI providers) are in the account menu.
- Only the shell stands in `RedesignScope`. A screen keeps its look and its layout until its part, so from 768 to 1023px it shows its phone layout beside the rail. The ground behind the screens stays theirs; in Dark it is `bg`.

### What is built and closed

Two constants of the build, both off: `themeChoice` and `walletManagement`. While the first is off, nothing sets `data-theme`. Once on, the account menu offers "Sáng", "Tối", and "Hệ thống", the sidebar "Sáng" and "Tối" with the theme in effect pressed; the device keeps the choice, and a device that has chosen none is Light. While the second is on, "Quản lý ví" shows as off until its screen exists (superseded by [ADR-065](ADR-065-redesign-wallets.md), which builds the screen and turns the second on).

### Search and the bell until a screen draws them

A row of the shell stands above every screen. From 768px it holds the search field and the bell of the overview board. On a phone it holds the avatar, search, and the bell, and a sub-page has none. Below 1024px, where the screens have no add button of their own, the row also holds "Thêm giao dịch", which opens quick add when held; it is not on a sub-page, as the old floating button was not. Each screen's part removes what its header takes over. In the finished design only the overview has a bell from 768px.

### Command palette

- It and its shortcuts exist from 768px. Below, the search button of a phone opens it, and it has a close button in place of the "Esc" key and no line of keys.
- Its look is the board's. The preview keeps "Thêm giao dịch", who read the text, and the values the product shows, among them the category and the day that the board's one line leaves out. It names the rules where the board names a model.
- The headings read "Màn hình" and "Thao tác". The action keeps its name "Nhập AI".

### Where the boards draw a thing in two ways, or not at all

| Subject | Taken |
| --- | --- |
| Space under the phone bar | 28px, as the screen boards, not the 20px of the navigation board |
| Theme segments | The `SegmentedControl` of 28px, without icons, for the 26px segments drawn |
| Phone avatar outside the overview band | `surface` with a `border` stroke, as the white avatar of the band |
| Account menu | 280px; lined up with the start of its trigger |

### Departures from the redesign spec

- A run that removes the old looks and legacy tokens and then opens the theme choice (AC-6) follows part 12. Part 13 is planned after it, because its eleven items need more than one run.
- Parts 4 to 12 may build a control that the boards draw and that only filters or shows data the screen already loads, although the spec says that these parts change nothing the product does. Controls that need more, such as exporting, a calendar view, or "Ghi nhớ đăng nhập", stay hidden and are listed by the part that meets them.

## Consequences

- Until its part, the phone overview greets nobody: the old header that did is gone, and the band that will is part 4.
- A person who used the avatar to reach the AI providers now takes one step more.
- Dark is not usable behind the shell until every screen has landed.
- Before `themeChoice` opens, the run that opens it sets `data-theme` before the first paint, and looks again at the setting row inside the menu: its place in the ARIA tree, and what the pointer does to the focus in it.
- `shadow-nav` and `shadow-fab` have no use left; the cleanup run removes them.
