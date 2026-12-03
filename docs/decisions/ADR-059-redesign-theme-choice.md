# ADR-059: The choice of a theme opens

- Status: Accepted
- Date: 2026-12-03
- Supersedes: that `themeChoice` of [ADR-047](ADR-047-redesign-app-shell.md#what-is-built-and-closed) is off; for a menu that holds a setting, the menu from 768px of [ADR-044](ADR-044-redesign-shared-components.md); the choice that [ADR-057](ADR-057-one-look.md) keeps closed.

## Context

Every screen has landed and no legacy token remains, so AC-6 of the [redesign](../specs/ui-redesign.md) allows users to choose the Dark theme. This is run 13 of the [record](../specs/ui-redesign-runs.md). [ADR-047](ADR-047-redesign-app-shell.md#consequences) asks the run that opens the choice to set `data-theme` before the first paint and to look again at the setting row inside the account menu. The user chose the inline script, allowed the change of the draft deployment spec, and chose the popover of buttons.

## Decision

### The choice

- `FEATURES.themeChoice` is on. The account menu offers "Sáng", "Tối", and "Hệ thống"; the sidebar offers "Sáng" and "Tối", with the theme in effect pressed. The rail and the phone bar have no control of their own; their account menu has it.
- The device keeps the choice in `localStorage` under `fintrack.theme`. The account does not keep it. A device that has chosen none is Light, also where its system is dark.
- The flag stays. Closing the choice again also takes the script out of `index.html`, since the script does not read the flag.

### Before the first paint

- A script at the top of the head of `apps/web/index.html` sets `data-theme` on `html`: `dark` for "Tối", and for "Hệ thống" on a dark system; else `light`. Storage that cannot be read gives `light`. It reads as `apps/web/src/lib/theme.ts` does. Once the app runs, it keeps the attribute, and follows the system and other tabs.
- The draft [deployment spec](../specs/phase-2-first-deployment.md) allows the script by `script-src 'self'` with the SHA-256 of its text. Every change of the script needs a new hash. The build keeps the script byte for byte, and a browser test serves the page with the policy of that spec, and with a wrong hash.

### A menu with a setting is a popover of buttons

- A check of the account menu at 1440px in Chrome read its accessibility tree: under the menu stood the group "Giao diện" with a radio group, where a menu may hold only menu items, separators, and groups of menu items. The keyboard and the pointer reached and left the row.
- So from 768px a menu with a setting opens as a modal dialog named by its label, with the look of a menu: the header, the rows as buttons, the setting at its place, and the lines. The focus starts on the first button. Tab and Shift+Tab move and wrap; the arrows belong to the control; typing finds no row; the trigger opens it by Enter or Space, not by the down arrow. Escape closes it and returns the focus, and a picked row runs once it is closed.
- A menu without a setting stays a menu, and a phone keeps its bottom sheet.
- Rejected: two menus around the setting, and the setting left inside the menu.

### Tests in Dark

The theme spec of `apps/e2e/tests` checks the first paint with the app's script blocked, the deployment policy, a choice that holds over a reload, and every route of the shell at 1440 and 390px with "Tối" stored. The other browser tests stay Light.

## Consequences

- In the account menu from 768px the arrows no longer move from "Cài đặt" to "Đăng xuất". The account menu is today the only menu with a setting.
- The check read the accessibility tree. No screen reader was run.
- No server sends the policy yet; the deployment does when it is built.
- Pictures of every screen and its overlays at 1440 and 390px in Dark showed nothing to fix. They are not in the repository.
- The page names no `theme-color`, so the bar of a phone browser keeps its own color.
