# UI redesign

Status: implemented

Approved by the user on 2026-12-02. The user added part 14 on the same day. Every part is built; the last runs of parts 13 and 14 ended on 2026-12-08 ([program record](ui-redesign-backend-runs.md)).

## Goal

Rebuild the look of the web app after a new design, in a Light and a Dark theme. Parts 1 to 13 change neither what the product does nor its API. Part 14 then builds the backend of the parts that part 13 keeps hidden.

References:

- Decisions: [ADR-043](../decisions/ADR-043-ui-redesign-foundations.md).
- Design standard: [`docs/DESIGN.md`](../DESIGN.md) and `packages/ui/src/theme.css`. Each part brings its values and rules there ([ADR-042](../decisions/ADR-042-design-md-source.md)).

## Requirements

### Rules for every part

- The new design wins where it differs from the product. A departure from it, or from an approved spec, needs an ADR.
- Light and Dark are both built, at 1440px and 390px, with the empty, loading, and error states.
- Existing components and conventions are extended before new ones are added. UI copy is Vietnamese without emoji.
- Colors, sizes, and radii come from tokens or the lists in `docs/DESIGN.md`. A value that no board and no token holds is not invented.
- Money uses `tabular-nums`; the ₫ sign is 62% of the number's size, in the muted color.
- Figures, names, and dates drawn on the boards are sample data and are never hard-coded.
- In parts 1 to 13, the API, the shared schemas, and the database do not change.
- `format:check`, `lint`, `typecheck`, `test`, `build`, and the browser e2e suite pass at the end of each part.

### Parts, in order

1. **Foundations:** tokens in both themes, Inter, the app icon.
2. **Shared components** in `packages/ui`: Select, Combobox, DatePicker, MonthPicker, TimePicker, Menu, Tooltip, FilterPopover, BottomSheet, Skeleton, and the existing components in the new style. On a phone, selects, calendars, and menus open as bottom sheets. It is built in three runs ([ADR-045](../decisions/ADR-045-redesign-pickers.md)).
3. **App shell:** sidebar (full and collapsed), workspace switcher, user menu with the theme control, mobile bottom navigation, command palette. The new breakpoints are 768px and 1280px.
4. **Overview.**
5. **Transactions.**
6. **Recurring transactions.**
7. **Budget.**
8. **Goals and funds.**
9. **Debts.**
10. **AI:** quick add and the AI provider settings.
11. **Notifications.**
12. **Auth.**
13. **Parts without a backend,** hidden behind a flag: the cash-flow chart; the monthly change of the total assets and of each wallet; the trend lines of the figure cards; the comparison of spending by category with the month before; wallet management with balance adjustment; forgot password and new password; custom categories; duplicating a transaction and making a recurring rule from one; creating and switching workspaces; the getting-started card of a new account; the email lock of an unverified address.
14. **The backend of part 13:** the API, shared schemas, and database that those parts need; each is turned on once it shows real data. It gets its own detailed spec and approval before any code.

Since 2026-12-03, parts 13 and 14 are built together, one vertical slice for each group of items, without a stage of hidden screens ([ADR-061](../decisions/ADR-061-redesign-vertical-slices.md)). Their detailed spec is [ui-redesign-backend.md](ui-redesign-backend.md).

A part that draws one of the items of part 13 on its own screen leaves it hidden; the product keeps showing any real data it has in that place.

## Acceptance criteria

- **AC-1:** After part 1, the tokens of both themes are in `theme.css`, the app is served in Inter with the new icon, and screens that are not redesigned differ only in font and tint pairs.
- **AC-2:** After part 2, every component of the list exists in `packages/ui`, works by keyboard, and is shown in the component gallery in both themes.
- **AC-3:** After part 3, every route sits in the new shell at the three widths, and every control of the shell does something, is visibly off, or is hidden.
- **AC-4:** After each of parts 4 to 12, the screens of that part and their modals match the design in both themes at 1440px and 390px, and what they could do before, they still do.
- **AC-5:** No part shows an invented figure, and a part without a backend cannot be reached in the product until part 14 gives it one.
- **AC-6:** Users can choose the Dark theme only once every screen has landed and no legacy token remains.

## Out of scope

- API, shared schema, and database changes in parts 1 to 13.
- `og-image.png`, which comes with deployment.
- The canvas page of earlier proposals.
