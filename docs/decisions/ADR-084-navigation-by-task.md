# ADR-084: Navigation by task

- Status: Accepted
- Date: 2026-12-08
- Supersedes, built on 2026-12-08 by the [navigation program](../specs/navigation-program.md): in [ADR-047](ADR-047-redesign-app-shell.md), the groups "Tài chính" and "Cài đặt" of the sidebar, the six entries of the rail, the four tabs of the phone bar, "Cài đặt" of the account menu leading to the AI providers, and the bell on the overview only from 768px; the search field and the bell in the wide screen headers of [ADR-048](ADR-048-redesign-overview.md) to [ADR-055](ADR-055-redesign-notifications.md) (`SearchField` in every screen that has it); the rule screen as a sub-page in [ADR-035](ADR-035-recurring-rules-screen.md) and [ADR-050](ADR-050-redesign-recurring.md); the goals and debts switch of ADR-052 and ADR-053; "Quản lý ví" in the account menu and the wallets marking "Tổng quan" in [ADR-065](ADR-065-redesign-wallets.md).

## Context

The user found the navigation unclear. A read of the shell on 2026-12-08 found seven problems, listed in the [spec](../specs/navigation-redesign.md#problems-found): six peer entries grouped by kind of data, "Định kỳ" with three homes, settings split over the sidebar, the account menu, and links inside screens, no way from the rail to the settings, "Nợ" hidden on a phone, the bell in different places by width, and a command palette that knows three screens. On 2026-12-08 the user chose, among the options offered:

- the sidebar grouped by task, over keeping the groups and fixing only the errors;
- the phone tabs "Kế hoạch" and "Tài khoản", over keeping the four tabs or a tab "Thêm";
- search and the bell at the top of the sidebar, over adding them to every header;
- a spec and this ADR before any code, then approved the spec as proposed: the theme choice leaves the sidebar foot, and "Kế hoạch" remembers its last screen for the session only.

## Decision

- **One place for each screen**, current in exactly one entry. Daily: Tổng quan, Giao dịch, Ví. "Kế hoạch": Ngân sách, Mục tiêu, Nợ. "Cài đặt" alone at the foot, opening a new page `/settings` that lists the AI providers, the notifications, and the theme.
- **"Định kỳ" is a tab of "Giao dịch"** at every width, matching its path `/transactions/recurring`.
- **Search and the bell belong to the shell** from 768px, at the top of the sidebar and the rail, on every screen. The wide headers drop them. A phone keeps them in its headers.
- **Phone bar:** Tổng quan, Giao dịch, add, Kế hoạch, Tài khoản. "Kế hoạch" carries a three-way switch between its screens. "Tài khoản" opens a new page `/account` with the account, the workspaces, Ví, Cài đặt, and "Đăng xuất".
- **The palette lists every screen.**
- **The back of a phone sub-page** leads to the previous screen, else to the screen that holds the way to it: "Cài đặt" for its two pages, "Tài khoản" for `/settings` and the wallets.
- No path of an existing screen changes, and nothing in the backend changes.

The details, the acceptance criteria, and the settled open questions are in the [spec](../specs/navigation-redesign.md).

## Consequences

- Two new pages, `/settings` and `/account`, with their tests. The account menu and `/account` share the workspace items, so the switcher's rules stay in one place.
- On a phone, the AI providers are one step further away (Tài khoản, Cài đặt, Nhà cung cấp AI) than through the avatar today; the getting-started card and quick add still link to them directly.
- The theme choice leaves the sidebar foot; it stays in the account menu and on `/settings`.
- Many browser tests click the old entries and need new steps.
- DESIGN.md changes with the build, not before, so that it keeps describing the product that runs.

## Alternatives

- Keeping "Tài chính" and "Cài đặt" and fixing only the errors: the sidebar stays a flat list that mixes kinds of task.
- A phone tab "Thêm" listing the rest: goals and debts one level deeper.
- Search and the bell in every screen header: repeated in each screen and dependent on each screen's part.
- A settings page with its own side navigation: too much for three items.
