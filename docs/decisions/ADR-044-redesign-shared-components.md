# ADR-044: Redesign shared components, floating layers

- Status: Accepted; [ADR-045](ADR-045-redesign-pickers.md) supersedes the split of part 2 into two runs, [ADR-057](ADR-057-one-look.md) the redesign scope, and [ADR-059](ADR-059-redesign-theme-choice.md) the menu from 768px where a menu holds a setting.
- Date: 2026-12-02
- Supersedes: the sheet radius of [ADR-043](ADR-043-ui-redesign-foundations.md#type-radius-and-elevation), and its rule that a menu takes the overlay shadow.

## Context

Part 2 of the [redesign](../specs/ui-redesign.md) builds the shared components. Screens not yet redesigned use some of the same components, and the new design draws some things in two ways or not at all. On 2026-12-02 the user chose how to split the part, how old screens stay as they are, and the shape of the bottom sheet.

## Decision

### Part 2 is built in two runs

1. The floating layers: `BottomSheet`, `FloatingLayer`, `Select`, `Combobox`, `Menu`, `Tooltip`, and the new look of `Button`, `Input`, `FieldError`, and `Skeleton`, with their tokens.
2. The date, range, month, and time pickers, `FilterPopover`, and the new look of `Chip`, `Tabs`, `Card`, `Dialog`, `Toast`, `EmptyState`, `MoneyInput`, and `AmountText`.

### A redesign scope gives older components the new look

A component that old screens use draws the new look only inside `RedesignScope`, a React context whose default is the old look. A context also reaches what Radix renders in a portal. Components that are new in the redesign always have the new look. No product screen uses either yet; each takes them in its own part.

Rejected: restyling in place, which would change every old screen at once against ADR-043; a setting on each use, which every part of a component such as `Dialog` would need; and a second package entry, which would duplicate behavior.

The cost is two sets of classes until the last screen lands, and a screen that lacks the scope silently shows the old look. A toast takes the new look only where its provider stands inside the scope.

### Behavior and dependencies

- `packages/ui` adds `@radix-ui/react-popover`, `@radix-ui/react-dropdown-menu`, and `@radix-ui/react-tooltip`, as [ADR-007](ADR-007-overlay-components.md) sets out for Radix.
- `Select` is a listbox of its own on the floating layer. `@radix-ui/react-select` has no search part and cannot stand in a bottom sheet.
- No library for a combobox, a draggable sheet, or dates is added. The second run looks at dates again.
- Below 768px a `Select` and a `Menu` open as a `BottomSheet`. A `Combobox` keeps its suggestions under the field, as no phone combobox is drawn.
- As in ADR-007, nothing animates and the handle of a sheet does not drag.

### New tokens

The boards draw these values and name none of them, so the names are the product's.

| Token | Light | Dark |
| --- | --- | --- |
| `danger-soft` | `#fee2e2` | `rgb(248 113 113 / 0.14)` |
| `backdrop` | `rgb(17 19 43 / 0.42)` | `rgb(0 0 0 / 0.6)` |
| `shadow-popover` | `0 16px 40px -12px rgb(0 0 0 / 0.22), 0 2px 6px rgb(0 0 0 / 0.05)` | `0 16px 40px -12px rgb(0 0 0 / 0.6), 0 2px 6px rgb(0 0 0 / 0.3)` |
| `shadow-halo-field` | `0 0 0 3px rgb(79 70 229 / 0.25)` | `0 0 0 3px rgb(129 140 248 / 0.25)` |
| `shadow-halo-button` | `0 0 0 3px rgb(79 70 229 / 0.35)` | `0 0 0 3px rgb(129 140 248 / 0.35)` |
| `shadow-halo-error` | `0 0 0 3px rgb(185 28 28 / 0.18)` | `0 0 0 3px rgb(248 113 113 / 0.18)` |

`danger-strong` `#dc2626`, with `on-danger` white, fills a confirming delete button in both themes. `radius-sheet` becomes 24px, and a new `radius-band` keeps 28px for the header band of a phone. `shadow-legacy-knob` holds the shadow that the switch of an old screen already had.

### Where the design draws a thing in two ways

| Subject | Taken | Not taken |
| --- | --- | --- |
| Top corners of a bottom sheet | 24px, as the phone sheets and phone screens draw them | 28px of the layout board and ADR-043 |
| Page behind a sheet | The values above, of the phone sheets | 0.40 and 0.55 of the feedback board |
| Spacing of a sheet | The phone picker board: sides 16px, gap 12px, title 17px | The wider spacing and upward shadow of the form screens; their parts look again |
| Menu and chart tooltip | The picker board: popover surface and shadow | The narrower menu and dark tooltip of the feedback board |
| Color of the overlay shadow | The value of ADR-043 | The black one of the feedback board |

### What the design does not draw

- The button names `dark` and `soft` take the primary and the secondary look. Hover dims a button to 94% brightness, or lifts it to 108% in Dark, as drawn for the primary one; a ghost button also takes the `surface-2` ground of a hovered row.
- In a list on a phone the chosen row has a filled radio circle, as drawn; the popover has a check.
- A search without a match reads "Không có kết quả", the words of the command palette. A search field reads "Tìm kiếm" unless its caller names it.
- A search ignores Vietnamese marks. Arrows stop at the ends of a list. The row that keeps the typed text is left out when the text equals a suggestion.
- A menu runs its action after it has closed and given the focus back, so that a dialog it opens keeps the focus.

### Left to later parts

The category grid and the "Chi" and "Thu" tabs of the category picker, the rows that create a category or a wallet, the subject row of an action sheet, the account menu, and the workspace switcher.

### The backend of part 13

The user added part 14 to the redesign: the API, shared schemas, and database for the parts that part 13 builds hidden. Parts 1 to 13 still change no API. Part 14 gets its own detailed spec and approval.

## Consequences

- Old screens look and behave as before. Only the knob shadow of their switch moved into a token.
- A tooltip does not open on touch, so what it says must be readable elsewhere on a phone.
- A dialog that a menu item opens without a trigger of its own does not give the focus back to the menu button; the screen has to do that.
- On a phone a menu button opens its sheet with Enter or Space, and the rows move by Tab.
- The design draws the ₫ in a chart tooltip at 10px, under the 11px floor of the product. The chart part settles it.
