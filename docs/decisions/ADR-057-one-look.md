# ADR-057: One look and one set of tokens

- Status: Accepted; the theme choice that it keeps closed opened with [ADR-059](ADR-059-redesign-theme-choice.md).
- Date: 2026-12-03
- Supersedes: the second set of tokens that [ADR-043](ADR-043-ui-redesign-foundations.md#consequences) keeps until the last screen lands; the redesign scope of [ADR-044](ADR-044-redesign-shared-components.md#a-redesign-scope-gives-older-components-the-new-look); the look of the toast and the `Sheet` component of [ADR-007](ADR-007-overlay-components.md).

## Context

Parts 3 to 12 of the [redesign](../specs/ui-redesign.md) rebuilt every screen. The old looks were still reached by the toasts, whose provider stood outside every redesign scope, by the wait for the session, by the gallery, and by files that nothing imported. This is run 11 of the [record](../specs/ui-redesign-runs.md). The user approved the run, and the six files it deletes.

## Decision

### One look

- Every shared component of `packages/ui` draws one look and needs no wrapper. `RedesignScope` is removed.
- `Sheet` is removed; `Dialog` and `BottomSheet` do its work.
- Six files are deleted: `sheet.tsx`, `sheet.spec.tsx`, and `redesign-scope.tsx` of `packages/ui`, and the unused `coming-soon-page.tsx`, `settings-nav.tsx`, and `debt-overlay.tsx` of the web app.
- Properties that only an old look read are removed, such as the tone of `Card` and of `TabsList`, and the currency tone of `AmountText`.
- Toasts take the redesign look everywhere. Their place and timing ([ADR-027](ADR-027-toast-placement-and-key-hints.md)), words, and actions stay.
- The wait for the session shows the redesign placeholders.
- The shell loses the row above a screen and the old ground and padding, which no route reached.
- On `/transactions`, the link to the recurring rules takes the hover of a secondary button.

### One set of tokens

- `theme.css` has one `:root` block and the Dark block. `html` takes `bg` and `text`.
- `chart-1` to `chart-7` and `chart-other` stay, as series colors the same in both themes: redesigned bars use them and no board gives a Dark value. The tint pairs and the wallet and band colors stay.
- `tokens.spec.ts` fails when a source names a token of the removed set or a default Tailwind radius. A bare `rounded` counts only as a word of a quoted string, since it is also an English word.

### The gallery and the standard

- The gallery shows one look, in the theme of its switch.
- [`DESIGN.md`](../DESIGN.md) describes one set. The codes F01 to F07 and S01 to S09 stay, and F01 to F06 now describe the components as redesigned.

### Not changed

The choice of a theme stays closed, so nothing in the product sets `data-theme`. It opens in run 13.

## Consequences

- A component or screen can no longer show an old look by missing a wrapper.
- The ring around the add button of the phone bar takes the page ground, `bg`, in Light too.
- Earlier ADRs, specs, and code comments still name old tokens and `RedesignScope`; they are history.
