# ADR-043: Redesign foundations

- Status: Accepted; the sheet radius, and the overlay shadow of a menu, are superseded by [ADR-044](ADR-044-redesign-shared-components.md), the second set of tokens ended with [ADR-057](ADR-057-one-look.md), and the choice of a theme opened with [ADR-059](ADR-059-redesign-theme-choice.md)
- Date: 2026-12-02
- Supersedes: the Fonts section of [ADR-006](ADR-006-design-system-foundation.md), and its secondary-action fill for every component that is redesigned. Reverses, as each part lands, the rules of [`docs/DESIGN.md`](../DESIGN.md) that this ADR names.

## Context

On 2026-12-02 the user asked for a new design to be built from a design canvas. It has screens and modals in a Light and a Dark theme, and eleven foundation boards: developer notes (FND-00), colors (FND-01), type (FND-02), layout (FND-03), controls, data display, navigation, feedback, the app icon (FND-08), and pickers (FND-09 to FND-11). A page of earlier proposals is outdated and not used.

The new design disagrees with the product on its basics: it has a sidebar, a Dark theme, another font, cards with a border and a shadow, smaller radii, and other breakpoints. The work is split into parts, each built and checked by itself ([spec](../specs/ui-redesign.md)), so the product has to stay usable while old and new screens stand side by side.

## Decision

### The new design wins, and lands part by part

Where the new design differs from the product, it wins. The repository stays the only source of design ([ADR-041](ADR-041-repository-only-sources.md), [ADR-042](ADR-042-design-md-source.md)): each part brings its values into `theme.css` and its rules into `docs/DESIGN.md`, and the docs do not link to the canvas. This reverses these rules of the product:

| Now | New |
| --- | --- |
| Top bar, no sidebar, desktop shell from 1024px | Sidebar of 248px from 1280px, collapsed to 72px from 768px, a mobile shell below 768px |
| Light only | Light and Dark |
| Be Vietnam Pro, weights 500 to 800 | Inter, weights 400 to 700 |
| Flat cards without border or shadow, 28px radius | Cards with a 1px border and a light shadow in Light, a 1px border alone in Dark, 16px radius |

The values taken from a board are the board's own. None is derived or interpolated.

### Token names

A new token takes the name of its canvas variable. The color variables are raw CSS variables in `theme.css`, and `styles.css` exposes them as utilities (`bg-surface`, `text-text-muted`, `border-border-strong`).

Where an old token already holds one of those names with another value, the old one is renamed with `legacy` and keeps its value, and its uses move to the new name:

| Old | Legacy name |
| --- | --- |
| `text-body`, `text-h1`, `text-h2` | `text-legacy-body`, `text-legacy-h1`, `text-legacy-h2` |
| `shadow-overlay` | `shadow-legacy-overlay` |
| `warning-border` | `legacy-warning-border` |
| `primary` | `brand-600`, which has the same value |

`display` and `border` take the new value at once, because no class used the old one. `primary-foreground`, `text-small`, and `text-caption` are unchanged. A screen that is not redesigned yet therefore keeps its sizes and colors. Only its font and its tint pairs change. The old scales and the legacy tokens are removed once no source uses them.

### Colors

| Token | Light | Dark |
| --- | --- | --- |
| `bg` | `#f5f6fb` | `#0b0c1a` |
| `surface` | `#ffffff` | `#141529` |
| `surface-2` | `#f2f3f9` | `#1b1d36` |
| `surface-3` | `#e9ebf5` | `#232546` |
| `border` | `#e4e6f1` | `#24264a` |
| `border-strong` | `#d6d9ea` | `#2e3160` |
| `text` | `#11132b` | `#eceefe` |
| `text-2` | `#2f3352` | `#c9cbe8` |
| `text-muted` | `#5f6483` | `#9599bd` |
| `primary` | `#4f46e5` | `#818cf8` |
| `primary-hover` | `#4338ca` | `#a5b4fc` |
| `primary-soft` | `#eef0ff` | `rgb(129 140 248 / 0.14)` |
| `on-primary` | `#ffffff` | `#0b0c1a` |
| `band` | `#1e1b4b` | `#16173d` |
| `success` | `#15803d` | `#4ade80` |
| `success-soft` | `#ecf8f0` | `rgb(74 222 128 / 0.12)` |
| `warning` | `#c2410c` | `#fb923c` |
| `warning-soft` | `#fff4ec` | `rgb(251 146 60 / 0.12)` |
| `warning-border` | `#fcdcc6` | `rgb(251 146 60 / 0.28)` |
| `danger` | `#b91c1c` | `#f87171` |

Wallet cards have four solid colors that are the same in both themes: `wallet-indigo` `#4338ca`, `wallet-magenta` `#a21caf`, `wallet-teal` `#0f766e`, and `wallet-slate` `#334155`.

A color that only a component or screen board uses is added by the part that builds it.

### Category tints

A category stores one of eight tint names, and that does not change. Each name takes the new pair of its hue. In Dark the background is the Dark text color at 14% opacity.

| Name | Light background | Light text | Dark text |
| --- | --- | --- | --- |
| `blue` | `#e0e7ff` | `#4338ca` | `#a5b4fc` |
| `mint` | `#ccfbf1` | `#0f766e` | `#5eead4` |
| `violet` | `#ede9fe` | `#6d28d9` | `#c4b5fd` |
| `peach` | `#ffedd5` | `#c2410c` | `#fdba74` |
| `pink` | `#fce7f3` | `#be185d` | `#f9a8d4` |
| `sky` | `#e0f2fe` | `#0369a1` | `#7dd3fc` |
| `green` | `#dcfce7` | `#15803d` | `#86efac` |
| `amber` | `#fef3c7` | `#92400e` | `#fcd34d` |

The boards also have a purple pair and a slate pair. No stored name selects them, so they are not added. A default category keeps its stored tint, so a category can show another hue than the sample of a board.

### Type, radius, and elevation

- Type (size and line height, weight, tracking): `display` 34/40, 700, -0.03em; `h1` 26/34, 700, -0.025em; `amount` 22/28, 700, -0.02em; `h2` 16/22, 700; `card-title` 15/22, 600; `body` 14/20, 500 or 600; `small` 13/18; `caption` 12/16; `overline` 11/14, 600, 0.06em, uppercase. Nothing is smaller than 11px.
- Radius by role: `kbd` 5, `badge` 6, `icon-sm` 8, `control` 9, `icon` 10, `notice` 14, `card` 16, `sheet` 28 (all px). Chips and switches are fully round.
- Elevation. `shadow-card`: in Light `0 1px 2px rgb(17 19 43 / .04), 0 4px 16px -8px rgb(17 19 43 / .10)`; in Dark none. `shadow-overlay`: in Light `0 24px 48px -12px rgb(17 19 43 / .28)`; in Dark `0 24px 48px -12px rgb(0 0 0 / .6)`. A card also has a 1px `border` stroke in both themes. In Dark an overlay layer sits on `surface-2` with a `border-strong` stroke.

### Font

The web app serves Inter itself through `@fontsource/inter`, weights 400, 500, 600, and 700, and no longer serves Be Vietnam Pro. Nothing asks for weight 800; money amounts that did use 700.

### How Dark is applied, and when users reach it

- Dark values apply under `[data-theme='dark']`, on any element, and the Tailwind `dark` variant keys on the same attribute. No style follows `prefers-color-scheme` by itself.
- Nothing in the product sets the attribute until the whole redesign has landed. The shell part builds the control "Sáng", "Tối", "Hệ thống" behind a flag that is off. The flag turns on in the part where every screen has landed and no legacy token remains, so no user sees a half-dark app.

### App icon

The icon is the board's version W1: two stacked wallet cards, a rising balance line, and an orange dot, on `#4f46e5`. The SVG sources are in `apps/web/icons`, with corner radius 17.9 on a 64 view box, 16 for the 16px size, and none for the full-bleed maskable version. `pnpm --filter @fintrack/e2e icons` renders the exports into `apps/web/public` with the browser that the e2e tests use. The icon keeps its colors in both themes, so these files are the one place outside `theme.css` that spells colors.

`og-image.png` is not made: the board does not draw its 1200 by 630 layout, and the page tag needs the production address. It comes with deployment. The PWA sizes are exported and not linked until there is a web manifest.

### Parts without a backend

FND-00 lists parts that the API cannot serve. They are built hidden behind a flag, show no invented figure, and change no API. Where the product already shows real data in the same place, that stays until the new part has data: the total-assets chart stays on the overview in place of the cash-flow chart (until [ADR-068](ADR-068-redesign-overview-cash-flow.md), which builds cash flow).

## Consequences

- Between parts, old and new screens differ. Every old screen changes its font and its tint pairs in the foundation part, including tint uses that are not categories, such as jar tiles and avatars.
- Two sets of tokens live side by side until the last screen lands.
- `docs/DESIGN.md` describes the new foundations and, until each part lands, the product patterns and screens as they still are.
- Wallet cards, categories, and the cash-flow chart need backend work before their new parts can be shown.
