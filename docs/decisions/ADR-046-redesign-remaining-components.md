# ADR-046: Redesign of the remaining shared components

- Status: Accepted
- Date: 2026-12-02

## Context

The third run of part 2 of the [redesign](../specs/ui-redesign.md) ([ADR-045](ADR-045-redesign-pickers.md#part-2-is-built-in-three-runs)) gives the shared components that old screens use their new look, and adds a segmented control. The design draws several of them in two ways. On 2026-12-02 the user chose which way, put the text area, the stepper, and the ratio slider with the screens that use them, and approved moving the switch into `packages/ui`.

## Decision

### The new look stays opt-in

The count of `Chip`, `Tabs`, `Card`, `Dialog`, `Toast`, `EmptyState`, `MoneyInput`, `AmountText`, and `Switch` draw the new look only inside `RedesignScope` (ADR-044); outside it they are as before. `SegmentedControl` is new and always has it. `Switch` moved from the web app into `packages/ui`, and its seven screens import it from there. A toast takes the look of the scope its `ToastProvider` stands in.

### New tokens

The boards draw these values and name none of them.

| Token | Value | Use |
| --- | --- | --- |
| `shadow-segment` | `0 1px 2px rgb(0 0 0 / 0.08)`; Dark `0.4` | Chosen segment |
| `shadow-knob` | `0 1px 2px rgb(0 0 0 / 0.25)` | Knob of the switch |
| `knob` | `#ffffff`, in both themes | Knob of the switch |
| `radius-segment` | 7px | Segment |

### Where the design draws a thing in two ways

| Subject | Taken | Not taken |
| --- | --- | --- |
| Dialog | The screen boards: 420px, 24px from the sides of a phone, a 44px icon box with 12px corners, title 18/26, text 14/21, gap 16 | The 360px dialog of the feedback board |
| Money field | The control board: a 36/44 amount, a 22px ₫, no stroke, 30px quick chips | The 34/42 field with a stroke of the form screens; their parts look again |
| Tabs | Pills, as the navigation board and the debt screen draw them | The grey track, which `SegmentedControl` takes |
| Place of a toast | Bottom center and the offset of a phone, as [ADR-027](ADR-027-toast-placement-and-key-hints.md) | A corner |

In Dark a pressed chip and the open tab write in `primary-hover`, as the boards draw; the chip of the second run wrote in `primary`.

### What the design does not draw

- A toast of the AI takes the `primary` tint, and the compact pill keeps its shape on the tokens of the card. A phone shows the same card.
- The buttons of a toast take 44px to touch below 1024px, as the old ones are that large there. The close button of an error is a real 44px box, so its icon stands further from the edge than drawn. The list of toasts keeps its focus ring.
- The actions of a dialog stand in the order they are given, the way out first. The neutral icon of a dialog is `surface-3` in Dark, where the dialog itself is `surface-2`. The neutral tone and the line over the actions of a form exist in the new look alone.
- The hero card and the income card keep their old look until their screens.
- The ₫ of an amount is 62% of the number and never under 11px, so under an 18px number it is larger than 62%. It is muted for every tone.
- The arrows of a segmented control wrap at the ends and choose as they move.
- On a phone, chips, tabs, segments, switches, quick amounts, and the close button of a dialog take 44px to touch (ADR-045).

### Sheet and the state of part 2

`Sheet` takes no new look. Its form on a phone is `BottomSheet`, and the forms on a desktop are drawn as dialogs; it goes away with its last old screen. Its close button already follows the scope.

With this run every component that [the spec](../specs/ui-redesign.md) lists for part 2 exists, and every older one has its new look except `Sheet`. The text area, the stepper, and the ratio slider of the date board come with the screens that use them.

## Consequences

- No product screen draws a new look yet; each takes them in its own part.
- A screen that adopts a dialog orders its actions again, the way out first.
- The transaction form still spells the message about an unreadable amount; its part takes the shared one.
