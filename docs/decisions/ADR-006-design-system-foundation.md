# ADR-006: Design system foundation

- Status: Accepted; the Fonts section, and the secondary-action fill for redesigned components, are superseded by [ADR-043](ADR-043-ui-redesign-foundations.md)
- Date: 2026-11-26
- Supersedes: —

## Context

[Phase 1, section 2](../specs/phase-1-foundation.md) brings the design tokens into code and builds the base components. Doing so raised points that [ADR-004](ADR-004-design-source-of-truth.md), the canvas, and `theme.css` do not settle together:

- The canvas fills secondary actions in two ways. The `secondary` button in F01 and F02 is `#E2E8F0`. Some secondary actions, such as the F05 dialog cancel button, the empty-state "Xóa bộ lọc" button, and round icon buttons, are `#F1F5F9`.
- `theme.css` loaded Be Vietnam Pro with a remote `@import`. The file is imported after `@import "tailwindcss"`, and Tailwind inlines that import, so a URL import would no longer be at the top of the stylesheet, where CSS requires it.
- The architecture spec expected a Tailwind preset in `packages/config`.

## Decision

### Secondary actions

Every secondary action uses `--secondary` (`#E2E8F0`), including neutral round icon buttons, with the F02 hover and pressed colors. This is an exception to ADR-004: it applies even where an artboard draws `#F1F5F9`. It covers actions only. Inputs, chips, panels, and the ghost button hover keep the fills the canvas gives them.

### Fonts

The web app serves Be Vietnam Pro itself through `@fontsource/be-vietnam-pro`, weights 500, 600, 700, and 800. `theme.css` imports nothing; its token values are unchanged.

### Tailwind and components

- Tailwind CSS v4 is configured in CSS. `packages/ui/src/styles.css`, exported as `@fintrack/ui/styles.css`, imports `theme.css`, maps the shadcn variables to utilities, and registers the package sources. `packages/config` holds no Tailwind preset.
- Components follow the shadcn/ui pattern and are written by hand, without the shadcn CLI.

### MoneyInput

`MoneyInput` is the F02 "Ô số tiền" panel: a typeable large amount with its sign and ₫, the quick-add chips, and an error line. It reads text with `parseVnMoney` (superseded by [ADR-092](ADR-092-english-money-in-forms.md)), so an amount below 1000 such as "500" is an error (superseded by [ADR-094](ADR-094-amount-fields-from-one.md)). A form takes the amount from its callback; the field takes no part in native form submission. The Chi/Thu toggle is left to the transaction form.

### States the canvas does not show

- A loading button is disabled, so it shows its spinner with the disabled look.
- A field with an error keeps its error border while it has focus.
- The money panel shows the focus ring while its amount has focus, and its placeholder is `ink-500`.
- A quick-add chip leaves unreadable text unchanged, and is disabled when its result would exceed `MAX_VND_AMOUNT`.
- A filter chip without a count has equal side padding and uses the button focus ring.
- The loading skeleton does not move when the user prefers reduced motion.

## Consequences

- Screens that show a `#F1F5F9` secondary action on the canvas look slightly darker in the product. A canvas sync must not undo this.
- The app makes no request to Google Fonts and the fonts work offline.
- Mobile touch targets of 44px are still owed where a component is smaller, such as the 36px button and the 40px filter chip.
