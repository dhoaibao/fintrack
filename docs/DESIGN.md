# FinTrack · Design standard

Shared UI design standard for FinTrack, a Vietnamese personal finance app. Indigo is the one accent, on a light blue-gray ground or, in Dark, a deep indigo one. Cards are quiet white surfaces with a hairline stroke, text carries the hierarchy, and color is kept for meaning.

A [redesign](specs/ui-redesign.md) is landing part by part ([ADR-043](decisions/ADR-043-ui-redesign-foundations.md)). The foundations below are the standard for every redesigned part. The rules and token sets marked "not yet redesigned", the component patterns, and the screens describe the product as it still is; each part rewrites what it replaces.

## Source of truth

Design has two sources, both in the repository ([ADR-042](decisions/ADR-042-design-md-source.md)):

- [`packages/ui/src/theme.css`](../packages/ui/src/theme.css) is the only file that holds token values, and it wins for them. The one exception is the app icon, whose files carry its colors.
- This document holds everything else: rules, component patterns, screen layouts, and the font sizes and radii outside the token scales.

How to use and change them:

- Take colors from the tokens. If a color has no token, add the token to `theme.css` first. Take font sizes and radii from the tokens, or from the lists below. Do not invent values.
- A design change is made here and in `theme.css`, together with the code. A change that departs from an accepted decision still needs an ADR.
- Until [ADR-042](decisions/ADR-042-design-md-source.md) the design source was a set of canvas artboards, which could not be rendered and have been removed. A deviation from an artboard that an earlier ADR records stays decided until a redesigned part replaces the screen.
- Earlier ADRs, specs, and code comments name artboards such as `S-Tx-Desktop` or `C-Controls`. A design rule that they state still applies to screens not yet redesigned; a comparison still to be made is made against this document. The cited text is in the git history at commit `bad175c`.
- Layout detail that this document does not carry is found only in the product code and the git history.

The product UI is in Vietnamese. Quoted Vietnamese strings in these docs are literal UI copy or sample input; do not translate them in the product. Product widths are 1440px for desktop and 390px for mobile.

## Rules for every screen

- **Money amounts:** a true minus sign "−", a dot as the thousands separator, and `tabular-nums`. The ₫ symbol is a separate, smaller span in a muted color. Income takes the success color; expenses keep the normal text color. Do not color expenses red.
- **Dates:** `dd/mm/yyyy`; weeks start on Monday. The default timezone is Asia/Ho_Chi_Minh; the workspace timezone applies ([ADR-002](decisions/ADR-002-money-and-tenancy.md)).
- **Mobile:** touch targets of at least 44px.
- **Category and jar colors:** always use a tint pair (background and text of the same name). Do not mix pairs.
- **Words with color:** a state is never told by color alone.
- **Budget pace:** always include a line of text ("Còn dư 2,33 tr so với nhịp", meaning 2.33 million under pace, or "Vượt nhịp 106.000 ₫", meaning 106,000 ₫ over pace); never show only the marker.
- **No emoji.** Icons are lucide-react.

## Rules for redesigned screens

- **Font:** Inter at 400, 500, 600, and 700. 700 for titles and amounts; 600 for labels, buttons, and card titles; 500 for content. Nothing below 11px.
- **Contrast:** secondary text keeps at least 4.5:1 in both themes.
- **Money:** the ₫ symbol is 62% of the number's size, in `text-muted`. Money in has a "+" and `success`.
- **Color has one job each:** `primary` (indigo) is the only accent, for the main action, links, the selected item, and the main series of a chart. `success` is only for money in and good states. `warning` (orange) is only for warnings, due items, and spending ahead of pace. `danger` is only for deleting and errors.
- **Fixed colors:** a wallet and a category keep their colors; filtering does not change them.
- **Two themes:** every redesigned screen works in Light and Dark. Use token names only, so that a theme changes values and nothing else.
- **Elevation:** a card is `surface` with a 1px `border` and `shadow-card`; in Dark the shadow is gone and the stroke stays. A dialog, sheet, or toast takes `shadow-overlay`. A list, menu, or chart tooltip that floats beside its trigger takes `shadow-popover` ([ADR-044](decisions/ADR-044-redesign-shared-components.md)). In Dark each of these sits on `surface-2` with a `border-strong` stroke.
- **Scope:** a redesigned screen stands inside `RedesignScope` (`packages/ui`), which gives the components that old screens share their new look.

## Rules for screens not yet redesigned

- **Font weight:** 700 for headings, money amounts, and jar names. 600 for labels, buttons, chips, and tabs, and for the jar names, card titles, empty-screen titles, and detail rows that the screens already set at 600. 500 for body text and secondary lines.
- **Secondary text:** use `ink-500` only on a white background. On a gray or tinted background use `ink-600`. Never use `ink-400` for text on a light background. On the dark toast, the secondary line is `ink-400` ([ADR-007](decisions/ADR-007-overlay-components.md)).
- **Money amounts:** the ₫ symbol is about 60% of the number's size, colored `ink-500` (`hero-currency` on the hero). Income is `success-fg`.
- **Control heights:** buttons are 36, 48, or 56px; inputs are 48px. Screens also use 40px for compact actions (such as the suggestion action on a phone), 44px for page header actions and the empty-state action, and 52px for dialog, sheet, and detail actions.
- **Cards:** flat, white on the `ink-bg` background, no border, no shadow, `radius-xl`. Shadows are only for overlay layers.
- **Selected items:** tabs, chips, and select buttons use an `ink-900` background with white text.
- **Secondary actions:** every secondary action, including neutral round icon buttons, uses `secondary`, not the lighter `ink-100` ([ADR-006](decisions/ADR-006-design-system-foundation.md)). This covers actions only; inputs, chips, panels, and the ghost hover keep their own fills.
- **Charts:** assign colors in order from `chart-1` to `chart-7`, bound to a fixed category; they do not change when filtering. Orange, sky, and green always come with a text label.
- **Category proportions:** use a segmented bar (28px high, 4px gap, `radius-xs`), not a donut. Rows, tiles, and previews use the compact form (10 to 12px high, 3px gaps, 4px corners).
- **Mobile bar:** a floating white pill; the active item shows its text, the others show only an icon; the Add button is separate, on the right.

## Tokens

Values are in [`theme.css`](../packages/ui/src/theme.css). `packages/ui/src/styles.css` maps its variables to utilities.

### Themes

Dark values apply under `[data-theme='dark']`, on any element, and the `dark:` variant keys on the same attribute. No style follows the color scheme of the system by itself. The product does not set the attribute until the whole redesign has landed.

### Colors of the redesign

| Token | Use |
| --- | --- |
| `bg` | App background |
| `surface` | Card, sidebar, input |
| `surface-2` | Secondary ground, group row, segmented control; overlay in Dark |
| `surface-3` | Progress track; a ground on `surface-2` in Dark |
| `border` | Card stroke, rule |
| `border-strong` | Stressed stroke, switch off |
| `text` | Titles, amounts |
| `text-2` | Body, labels |
| `text-muted` | Notes, secondary lines, ₫ |
| `primary`, `primary-hover` | Main button, link, selected item |
| `primary-soft` | Soft ground of a badge or a selected item |
| `primary-soft-strong` | Tile of the workspace in the sidebar |
| `on-primary` | Text on `primary` |
| `band` | Header band on a phone |
| `success`, `success-soft` | Money in, done, on pace |
| `warning`, `warning-soft`, `warning-border` | Warning, due, over pace |
| `danger` | Delete, error |
| `danger-soft` | Ground of a soft delete button |
| `danger-strong`, `on-danger` | Button that confirms a delete, the same in both themes |
| `backdrop` | Page behind a bottom sheet or a dialog |
| `knob` | Knob of the switch, white in both themes |
| `wallet-indigo`, `wallet-magenta`, `wallet-teal`, `wallet-slate` | Solid fill of a wallet card, the same in both themes |
| `on-wallet`, `wallet-text`, `wallet-shade`, `wallet-glow`, `wallet-glow-soft` | Text, ₫, boxes, and circles on a wallet card |
| `on-band`, `band-label`, `band-muted`, `band-action`, `band-fill`, `band-good`, `band-good-soft`, `band-avatar`, `on-band-avatar` | Text, buttons, badge, and avatar on the header band; the first three also on the panel of the auth screens |
| `band-glow`, `band-glow-soft` | The two circles of the panel of the auth screens, the same in both themes |

The utilities carry the token name: `bg-surface`, `text-text-muted`, `border-border-strong`.

### Tint pairs

| Pair (background, text) | Typical use |
| --- | --- |
| `tint-blue-bg`, `tint-blue-fg` | Food, essentials, vehicle or brand icons |
| `tint-mint-bg`, `tint-mint-fg` | Transport, financial freedom, vehicle loan |
| `tint-violet-bg`, `tint-violet-fg` | Education, book, recurring badge |
| `tint-peach-bg`, `tint-peach-fg` | Enjoyment, credit card, avatar |
| `tint-pink-bg`, `tint-pink-fg` | Giving, gift, entertainment |
| `tint-sky-bg`, `tint-sky-fg` | Travel, internet |
| `tint-green-bg`, `tint-green-fg` | Savings, income, emergency fund |
| `tint-amber-bg`, `tint-amber-fg` | Bills, upcoming |

Both sets of screens use these pairs, and they have a Light and a Dark value. Category records name one of the eight (`categoryColorTokenSchema` in `packages/shared`).

### Tokens of screens not yet redesigned

Light only. They go away once no source uses them.

| Token | Use |
| --- | --- |
| `background`, `foreground` | App background and default text |
| `card`, `card-foreground` | Cards |
| `popover`, `popover-foreground` | Popovers |
| `primary-foreground` | Text on a `brand-600` action |
| `secondary`, `secondary-foreground` | Every secondary action |
| `muted`, `muted-foreground` | Muted fill; secondary text on white only |
| `muted-foreground-on-tint` | Secondary text on gray or tint |
| `accent`, `accent-foreground` | Soft brand fill and its text |
| `destructive`, `destructive-foreground` | Destructive action |
| `input` | 2px strokes of fields |
| `ring` | Focus ring |
| `radius` | shadcn base radius (card) |
| `hero`, `hero-foreground`, `hero-label`, `hero-currency` | Total assets hero: fill, amount, labels, ₫ |
| `shadow-legacy-overlay`, `focus-ring`, `scrim` | Overlay shadow, field halo, page behind an overlay |
| `shadow-legacy-knob` | Knob of the switch |
| `brand-50` | Selected row, newly saved row, selected option card |
| `brand-100`, `brand-200`, `brand-300` | Soft fills and their hover and pressed states; `brand-200` labels on the hero |
| `brand-400`, `brand-500` | Toast countdown bar; decoration on blue |
| `brand-600`, `brand-700` | Main action and hover; controls on the hero; links |
| `brand-800`, `brand-900` | Pressed; strong text on `brand-100` |
| `ink-bg` | App background |
| `ink-50` | Inset panel, table header row |
| `ink-100` | Neutral chip, track, input panel, row dividers |
| `ink-200`, `ink-300` | Strokes, skeletons; empty radio, checkbox, switch off, sheet handle |
| `ink-400` | Icons and borders; text only on the dark toast and dark bars |
| `ink-500`, `ink-600` | Secondary text on white; on gray or tint |
| `ink-700`, `ink-800` | Ghost button text; controls on dark surfaces |
| `ink-900` | Text, selected items, dark button, toast, chart tooltip, pace marker |
| `chart-1`, `chart-2`, `chart-3`, `chart-4`, `chart-5`, `chart-6`, `chart-7` | Series colors in fixed order. `chart-4`, `chart-6`, `chart-7` are under 3:1 on white and need a text label |
| `chart-other` | Only "Khác" |
| `success-bg`, `success-fg`, `success-border` | Done, on pace, income; `success-border` is also the status dot |
| `warning-bg`, `warning-fg`, `legacy-warning-border` | Faster than pace, behind, needs a look |
| `danger-bg`, `danger-fg`, `danger-border` | Errors, over limit, soft danger button |
| `danger-solid`, `danger-bg-hover` | Confirm-delete button and unread dot; soft danger hover |

`packages/ui/src/styles.css` adds `shadow-focus-ring` (the field halo, from `focus-ring`) and `shadow-button-ring` (keyboard focus on a button: a 3px `card` gap, then a ring of `ring` out to 6px).

## Typography

The font is Inter (`font-sans`), served by the app.

### Redesigned screens

Sizes are the same in both themes.

| Token | Size / line | Weight | Tracking | Use |
| --- | --- | --- | --- | --- |
| `text-display` | 34 / 40 | 700 | -0.03em | Total assets on the overview and the amount of the fund |
| `text-h1` | 26 / 34 | 700 | -0.025em | Desktop page title |
| `text-amount` | 22 / 28 | 700 | -0.02em | Amount on a figure card (20px on a wallet card) |
| `text-h2` | 16 / 22 | 700 | none | Section title on a phone |
| `text-card-title` | 15 / 22 | 600 | none | Title in a card |
| `text-body` | 14 / 20 | 500, or 600 | none | Row name, content, large button |
| `text-small` | 13 / 18 | 500, or 600 | none | Description, button, field label |
| `text-caption` | 12 / 16 | 500, or 600 | none | Secondary line, badge, note |
| `text-overline` | 11 / 14 | 600 | 0.06em, uppercase | Sidebar group, column header |

`text-small` and `text-caption` serve both sets and carry no weight of their own.

Sizes outside the token scale:

| Size / line (px) | Where |
| --- | --- |
| 13 / 16 | Day and month in a picker |
| 13 / 19 | Count and short help of the recurring rules on a phone, unit at the end of a field, way over the title, line under the title of a form, amount at the end of a floating list row, month in the stepper, link under a filter section, ₫ of a filter amount, label of a switch or a tab, text of an empty region, text of the pace note, of the leftover offer, and of a budget setting on a phone, labels, lines, and headings of the goal and debt screens, of quick add, and of the provider screen, text of a notification and of its settings, lines and the resend link of the auth screens |
| 14 / 18 | Hour and minute in a time column |
| 14 / 19 | Row of a floating list, menu, or filter |
| 16 / 23, 700 | Colon between the time columns |
| 12 / 17 | Chart tooltip, count in a filter row, notes of the goal figures, lines of the debt screens, of quick add, and of the provider screen, copyright line of the auth panel |
| 12 / 28 | "Xóa tất cả" beside the applied filters |
| 15 / 21 | Row of a bottom sheet |
| 17 / 24, 700 | Title of a bottom sheet, of the full-screen transaction detail, and of the sub-page of the recurring rules, title of a goal, of a debt, of the AI providers, and of the notification settings on a phone |
| 14 / 21 | Text of a dialog, line under the title of an auth screen |
| 18 / 26, 700 | Title of a dialog and of the quick add sheet, name beside the logo of an auth screen below 1024px (tracking -0.02em) |
| 15 / 21, 600 | Title of an empty region, name of a provider in its list |
| 15 / 21, 700 | Amount of a debt tile and of a debt table row, month in the form of the extra amount, count of the items of quick add |
| 12 / 18 | Note under the chain of providers |
| 16 / 24, 600 (placeholder 500) | Sentence field of quick add |
| 11 / 16, 500 | Note under a provider figure on a phone |
| 16 / 23, 600 | Title of an empty screen and of an empty notification list |
| 16 / 23, 700, tracking -0.02em | Name beside the logo in the sidebar |
| 11 / 14, 500, no tracking | "Không gian" over the name of the workspace, time of a row of S03 on a phone, line of a debt tile |
| 11 / 14, 600, no tracking | Key cap of the shell and of quick add, name of a tab of the phone bar |
| 12 / 14, 700 | Initial in the tile of the workspace |
| 12 / 16, 700 | Initial on a wallet card |
| 13 / 19, 700 | Amount of a goal and of the budget panel on the overview |
| 20 / 26, 700, tracking -0.02em | Balance on a wallet card |
| 18 / 26, 700 | Figure of a month card on a phone, on S01 and S03; figure of the budget summary, and of a provider figure on a phone (tracking -0.02em) |
| 24 / 30, 700, tracking -0.025em | Page title of S03 and of the budget on a phone, and of the goals and debts |
| 30 / 44, 700, tracking -0.03em | Amount of the transaction detail; what is left of the budget period; total of the debts |
| 20 / 29, 700, tracking -0.02em | Amount spent of a jar, name beside the logo in the auth panel |
| 14 / 20, 700 | Figure of the budget summary on a phone |
| 15 / 18, 700 and 11 / 13, 600 | Day and month in the date tile of a payment |
| 11 / 14, 600, tracking 0.04em, uppercase | Column heads of the latest rows and of the debt table |
| 11 / 14, 600, no tracking | Type badge of a wallet card, month under the asset chart |
| 14 / 20, 700 | Initials in a 36px avatar, title of an unread notification |
| 16 / 23, 500 | Field of the command palette |
| 12 / 17 and 13 / 19, 700 | Initials in a 32px and a 40px avatar |
| 12 / 17 | Line under the title of the palette preview |
| 13 / 20 | Text of an empty screen, lines of "Cách hoạt động", description of a budget method |
| 12 / 17, 600 | Next date of a recurring rule, auto line of a goal card |
| 22 and 36 / 44 | ₫ and amount of the money field |
| 16 / 26, 500 | Line of the auth panel |
| 28 / 36, 700, tracking -0.025em | Title of an auth screen from 1024px |
| 36 / 44, 700, tracking -0.03em | Title of the auth panel |
| 28 / 40, 700 | Amount of the fund on a phone, and of one debt |
| 16 / 23, 700 | Title of the offer of a fund, amount saved on a goal card (tracking -0.02em), month and interest of a debt strategy, amount of an item of quick add, initial in a 40px provider tile |
| 12, 15, 17, 23, and 34, 700 | Percent inside a goal ring of 52, 64, 72, 96, and 140px |

### Screens not yet redesigned

| Token | Weight | Tracking | Use |
| --- | --- | --- | --- |
| `text-legacy-h1` | 700 | -0.03em | Desktop page title |
| `text-legacy-h2` | 700 | -0.02em | Section and settings page title |
| `text-h3` | 700 | -0.02em | Card title, sheet title |
| `text-legacy-body` | 500 | none | Body; row title at 600 |
| `text-body-sm` | 500 (600 as label) | none | Dense text, buttons, tabs, table rows |
| `text-small` | 500 | none | Secondary lines |
| `text-caption` | 600 | none | Badges, table header, hints |

Sizes outside the token scale:

| Size (px) | Where |
| --- | --- |
| 11 | Row tag, small status pill, unread count, error code |
| 16 | Small card, section, and notice titles; detail title |
| 17 | Phone sub-page header, palette field, ₫ beside 24 |
| 19 | Wordmark "FinTrack", ₫ beside 30 |
| 20 | Dialog-size titles (empty screen), jar amounts |
| 22 | Dialog and filter-sheet title, ₫ beside 36 |
| 28 (line 36) | Phone tab-screen title |
| 29, 44 (line 52) | ₫ and amount of the money input |
| 30 | Month card amounts, summary cards |
| 31, 52 (line 60) | ₫ and amount of the desktop hero and fund hero |
| 34, 56 (line 64) | ₫ and amount of the largest hero (F03) |
| 36 (line 44) | Phone hero and lead amounts |
| 40 | Detail and total amounts |

Money amounts use `AmountText` (`packages/ui`). On screens not yet redesigned it takes one of these number and ₫ pairs: 15/13, 18/13, 20/14, 24/17, 30/19, 36/22, 40/24, 52/31, 56/34; on redesigned screens the same numbers have a muted ₫ at 62%, never under 11px. Amount tracking is -0.02em at 18 to 24, -0.03em at 30, and -0.04em from 36. Short amounts in dense places read "5,2 tr" or "640k".

## Radius, spacing, and elevation

### Redesigned screens

| Token | Size | Use |
| --- | --- | --- |
| `radius-kbd` | 5px | Keyboard key |
| `radius-badge` | 6px | Badge |
| `radius-segment` | 7px | Segment of a segmented control |
| `radius-icon-sm` | 8px | Small icon box |
| `radius-control` | 9px | Button, input |
| `radius-icon` | 10px | Icon box, date cell |
| `radius-notice` | 14px | Warning card; floating layer of a picker |
| `radius-card` | 16px | Card, wallet card |
| `radius-fab` | 20px | Add button of the phone bar |
| `radius-sheet` | 24px | Top corners of a bottom sheet; the panel of the auth screens |
| `radius-band` | 28px | Header band on a phone |

Chips and switches are fully round. Outside the scale: 2px on the color square of a chart tooltip and of a debt tile; 12px on the icon box of a dialog, the user block of the sidebar, the preview of the command palette, the buttons of the phone band, the panel of the budget card, the leftover offer of the budget, the icon tiles and the auto panel of the goals, the icon tiles and the debt tiles of the debts, the head tile, field, and total bar of quick add, the tiles of the provider chain, and the quick-add field of an empty month; 20px on the quick add dialog; 3px on the bar of the current sidebar entry, the color square of a wallet, and the parts and color squares of a budget strip; 1px on the mark of an even pace.

- Spacing steps: 4 (icon and text), 6 (badge), 8 (group of buttons), 12 (inside a row), 16 (between cards), 20 (card padding), 24 (between regions), 32 (page margin), 48 (page end).
- Elevation: `shadow-card`, `shadow-overlay`, and `shadow-popover`, as the rules above say; `shadow-segment` raises a chosen segment, `shadow-knob` a switch knob, and `shadow-add` the add button of the phone bar. A wallet card casts `0 12px 24px -16px` of its own fill, and in Dark takes a 1px inner stroke of `wallet-glow` instead.
- Halos of 3px: `shadow-halo-field` on a focused or open field, `shadow-halo-button` on a button with keyboard focus, `shadow-halo-error` on a field in error.

### Screens not yet redesigned

| Token | Use |
| --- | --- |
| `radius-xs` | Checkbox, keyboard key, segment of a proportion bar |
| `radius-sm` | Square icon box (logo) |
| `radius-md` | Input, date field, table header and row |
| `radius-lg` | Jar, wallet, notice, toast, item card, small summary card |
| `radius-xl` | Card |
| `radius-2xl` | Desktop hero, dialog, sheet (top corners) |

- Outside the scale: fully round (buttons, chips, tabs, badges, bars, icon circles); 4px segments of the compact bar; 3px and 2px on the pace marker and thin chart marks.
- Spacing steps: 4, 8, 12, 16, 20, 24, 32, 48. Desktop grid gap 20px; card padding 24 to 28px; phone stack gap 14px, page side padding 16px.
- Shadows: `shadow-legacy-overlay` (dialog, sheet, popover, toast, floating bar of selected rows). A ring drawn inside a card to mark a state (item confidence, focus) is not elevation.
- Fixed heights: list row 64px (icon 44px); table row 60px (icon 36px); table header 40px.

Motion, on all screens: none on dialogs, sheets, and toasts. Skeleton pulse and button spinner only; the skeleton stops under reduced motion, the toast countdown does not.

## Layout of the redesign

The shell is built ([ADR-047](decisions/ADR-047-redesign-app-shell.md)); F07 describes it. A screen not yet redesigned stands inside it with its own layout, the wide one from 1024px.

| Width | Shell |
| --- | --- |
| From 1280px | Sidebar of 248px, which folds into the rail; page margin 32px, content up to 1136px on a 12-column grid with 16px gaps. A side column is 352px |
| 768 to 1279px | The sidebar collapses to icons, 72px; page margin 32px |
| Below 768px | Margin 16px, a header band and a bottom navigation bar, touch targets of at least 44px |

## Components of the redesign

Built in `packages/ui` over Radix behavior ([ADR-044](decisions/ADR-044-redesign-shared-components.md), [ADR-045](decisions/ADR-045-redesign-pickers.md), [ADR-046](decisions/ADR-046-redesign-remaining-components.md)). The gallery (`pnpm build && pnpm --filter @fintrack/web gallery`) shows each in both themes. A component that old screens use draws these only inside `RedesignScope`.

### Buttons

| Variant | Fill and text |
| --- | --- |
| primary (also `dark`) | `primary`, `on-primary` |
| secondary (also `soft`) | `surface` with a `border` stroke, `text` |
| ghost | none, `text-2`; `surface-2` on hover |
| danger | `danger-soft`, `danger` |
| danger-solid | `danger-strong`, `on-danger` |

- Sizes: 34px (side padding 14, `text-small`), 38px default (the same), 44px for the main action on a phone (18, `text-body`). Icon buttons: 32, 38, and 44px, with a 17px icon, or 20px at 44px. All 600, `radius-control`, gap 8.
- Hover: 94% brightness, 108% in Dark. Keyboard focus: `shadow-halo-button`. Disabled is 40% opacity.

### Fields

- 40px, `radius-control`, `surface` with a 1px `border`, side padding 12, `text-body`. The label stands 6px above in `text-small` 600 `text-2`.
- Focus: `primary` stroke with `shadow-halo-field`. Error: `danger` stroke with `shadow-halo-error`, kept on focus, and a `text-caption` `danger` line with a 13px icon that says how to fix it.
- Disabled: `surface-2`, `text-muted`, 60% opacity.

### Floating layers and bottom sheets

- From 768px, what a field opens floats 8px under it: `surface` with a `border` stroke (Dark: `surface-2`, `border-strong`), `radius-notice`, `shadow-popover`, padding 6.
- Below 768px it is a bottom sheet on `backdrop`: `radius-sheet` top corners, padding 10 above, 16 at the sides, and 24 below, gap 12, a 36 by 4px handle, the title with a 36px close button, and the main action at the bottom. Its top stays at least 64px down.
- A sheet may draw a head in place of its title: an icon, the title (18px) over a line, and a 32px close button; and it may stand on `bg`, as quick add does.
- **Select:** rows 40px (48px with a second line, 56px in a sheet), `radius-control`; the pointed row is `surface-2` (Dark: `surface-3`); the chosen one has a `primary` check, or in a sheet a filled radio circle. Groups have a `text-overline` heading. A disabled row is at 55% opacity. A searchable list has a search field that stays at its top; on a phone the list, not that field, takes the focus.
- **Combobox:** a field that takes any text, with suggestions under it on every width (52px rows, the typed part bold) and a last row `Dùng “…”` with "Tên mới".
- **Menu:** at least 230px, rows 36px with a 16px icon and, at the end, a key hint 22px high; a destructive action is `danger`, apart under a line. In a sheet: 52px rows with 18px icons and no key hints. Over its rows it may have a header about its subject, and among them one setting, a label with a control that leaves it open; with a header it is 280px. It lines up with the end of its trigger, or its start, and keeps 8px from the edge of the window.
- **Tooltip:** a line about a control is `text` ground with `bg` text, `text-caption` 600, `radius-icon-sm`, with an arrow. The values of a chart point stand on the floating surface, at least 190px: a title, a row for each series with its 8px color square, and an optional note under a line. A touch opens neither form.

### Checkboxes and chips

- **Checkbox:** 18px, `radius-kbd`; off, a 1.5px `border-strong` stroke; on, `primary` with a 12px `on-primary` check. Focus: `shadow-halo-button`.
- **Chip:** 30px, round, side padding 12, `text-caption` 600, `surface` with a `border` stroke and `text-2`; pressed, `primary-soft` with a `primary` stroke and text.

- A chip may end with a count: an 18px round badge, 11px 700, `primary` with `on-primary` when pressed, else `surface-2` with `text-muted`. In Dark a pressed chip writes in `primary-hover`.

### Tabs and segmented control

- **Tabs:** a round track on `surface` with a `border` stroke, padding and gap 4; tabs 36px (34px on a phone), side padding 14, `text-small` 600 `text-muted`; the open one `primary-soft` with `primary` (Dark: `primary-hover`).
- **Segmented control:** a `surface-2` track with `radius-control`, padding 3, gap 2; segments 28 or 32px with `radius-segment`, `text-caption` 600 `text-muted`; the chosen one `surface`, `text`, `shadow-segment`. In a form the segments share the width.
- **Switch:** a 36 by 20px track, `primary` on and `border-strong` off, with a 16px `knob` and `shadow-knob`; a label in 13px 500 `text-2`, 8px away.

### Cards, dialogs, and empty states

- **Card:** `surface`, a 1px `border`, `radius-card`, `shadow-card`, padding 20.
- **Dialog:** 420px, 24px from the sides of a phone, on `backdrop`; `surface` (Dark: `surface-2`, `border-strong`), `radius-card`, `shadow-overlay`, padding 24, gap 16. A 44px icon box on `danger-soft`, or `surface-2` (Dark: `surface-3`); title 18px 700; text 14px `text-2`, 6px under it; 38px buttons at the right, the way out first. A form has a 32px close button and a line over its actions.
- **Empty state:** a card, centered, gap 10. Of a region: a 48px icon box with `radius-notice`, title 15px, text up to 260px in `text-muted`, a 34px button. Of a screen: 52px with `radius-card`, title 16px, text up to 360px, a 38px button.

### Toasts

420px, `surface` (Dark: `surface-2`, `border-strong`), a 1px `border`, `radius-notice`, `shadow-overlay`: a 28px icon box tinted 14% with `success`, `danger`, or `primary`; title `text-small` 600; a `text-caption` `text-muted` line; a 30px action on `surface-2` (Dark: `surface-3`); a 2px `primary` countdown. Place and timing are those of ADR-027.

### Money

- **Money field:** a `surface-2` panel with `radius-notice`, padding 16, gap 8; the amount 36px 700 and a 22px ₫ in `text-muted`; 30px quick chips on `surface` with a `border` stroke.
- **Amounts:** `tabular-nums`, the ₫ at 62% of the number and never under 11px, in `text-muted`.

### Pickers

Values are `YYYY-MM-DD`, `YYYY-MM`, and `HH:mm`; the caller gives today and now in the workspace time zone. Each floats from 768px and is a bottom sheet below, with its actions at the bottom and touch areas of at least 44px ([ADR-045](decisions/ADR-045-redesign-pickers.md#touch-areas-on-a-phone)).

- **Date:** a field reading `dd/mm/yyyy` with a 16px calendar icon; a 280px layer, padding 10. The head has 30px arrows and "Tháng 12, 2026" in `text-body` 700. Weeks start on Monday under 28px `text-overline` names without tracking; days are 34px circles, rows 2px apart. The picked day is `primary`; today has a 1.5px `primary` ring; days of other months are `text-muted`. A debt due is a 4px `warning` dot under the day, a recurring run a `text-muted` one, with a legend. Under a line: the chips "Hôm nay" and "Hôm qua".
- **Date range:** the field reads "01/12 – 16/12/2026". Chips "Tháng này", "Tháng trước", "7 ngày", "30 ngày"; both ends `primary`, the days between on `primary-soft`; under a line, "Xóa" and "Áp dụng". Nothing changes before "Áp dụng".
- **Month:** a 38px stepper with `radius-control`: 30px arrows around "Tháng 12/2026" and a 15px chevron. Its 280px layer has the year between two arrows and a 4 by 3 grid of 40px months with `radius-icon`, the chosen one `primary`; under a line, the caller's note and "Tháng này". A month outside the limits is at 40% opacity.
- **Time:** a field that takes "1230", "12h30", "12:30", "930", or "9h", with a clock button; a 200px layer, padding 8, with a column of hours and one of minutes in steps of five, 34px rows with `radius-icon-sm`, the chosen one `primary`, rows two or more away in `text-muted`; under a line, "Bây giờ" and "Xong".

### Filters

- The trigger is a 34px secondary button "Lọc" with a 16px icon; with filters it reads "Lọc · 3" and takes a `primary` stroke.
- A 290px layer, padding 6: sections with a `text-overline` uppercase heading, apart by a line. A row is at least 36px: a checkbox, an optional 24px leading shape, the name, and a count in `text-caption`. Choices without an order are chips. An amount has two fields, "Từ" and "Tối đa", each with ₫ in `text-muted`. Under a line: "Xóa lọc" and the apply button, whose words the caller gives.
- Applied filters are 28px round chips on `primary-soft` in `primary` `text-caption` 600, each with a 13px remove button, and "Xóa tất cả" in `text-muted`.

### Loading

Skeleton shapes on `surface-3` in the form of the content: lines with `radius-badge`, blocks with `radius-icon`, circles.

## Icons and the app icon

Icons are lucide-react with a 2px stroke and round caps. On redesigned screens: 14px in a badge or key, 16px in a button or input, 17px in a 36px icon box, 18px in the sidebar, 20px in a 44px icon box, 22px in the bottom bar. Screens not yet redesigned use 2.4 to 2.6 strokes on small action icons, and an icon that stands alone sits in a tint circle, 20px in 44px.

The app icon is two stacked wallet cards with a rising balance line that ends in an orange dot, on the indigo of the Light `primary`, with corners rounded at 28% of the side. It keeps its colors in both themes. Do not recolor the cards, add a shadow, stretch it, or place it on a busy image; around the horizontal logo with the name, leave at least half the icon's height free. The sources are in `apps/web/icons`; `pnpm --filter @fintrack/e2e icons` renders the exports into `apps/web/public`. The link-preview image is not made yet ([ADR-043](decisions/ADR-043-ui-redesign-foundations.md#app-icon)).

## Component and screen codes

| Code | Name | Former artboard (history) | Build phase |
| --- | --- | --- | --- |
| F01 | Tokens | `C-Tokens` | 1 |
| F02 | Controls: button, input, tab, chip, switch, badge | `C-Controls` | 1 |
| F03 | Finance cards: hero, income/expense, jar, wallet, goal, AI card | `C-Cards` | 1 (hero, income/expense) · 2–3 (the rest) |
| F04 | Lists, tables, filters, date range picker | `C-Lists` | 1 |
| F05 | Toast, inline notice, dialog, sheet, empty/error/loading states | `C-Feedback` | 1 |
| F06 | Charts | `C-Charts` | 3 |
| F07 | Desktop and mobile app shell, command palette | `C-Shell` | 1 |
| S01 | Overview | `S-Overview-*` | 1 (reduced) · 3 (full) |
| S02 | AI quick add | `S-QuickAdd-*` | 2 |
| S03 | Transactions | `S-Tx-*` | 1 |
| S04 | Budget | `S-Budget-*` | 3 |
| S05 | Goals and funds | `S-Goals-*` | 3 |
| S06 | Debts | `S-Debts-*` | 3 |
| S07 | Settings · AI providers | `S-AI-*` | 2 |
| S08 | First run | `S-Empty-*` | 1 |
| S09 | Sign-in, sign-up, and email verification | none | 1 |

## Component patterns

F01 to F06 describe the components as they are before the redesign, in the tokens of screens not yet redesigned. F07 describes the shell as redesigned.

Components live in `packages/ui`, written by hand in the shadcn/ui pattern over Radix behavior ([ADR-006](decisions/ADR-006-design-system-foundation.md), [ADR-007](decisions/ADR-007-overlay-components.md)).

### F01 Tokens

The values are in `theme.css`; their roles, type, radius, and elevation are in the sections above, under "not yet redesigned".

### F02 Controls

| Button variant | Rest, hover, pressed | Text |
| --- | --- | --- |
| primary | `brand-600`, `brand-700`, `brand-800` | `primary-foreground` |
| dark | `ink-900`, `ink-800`, `ink-700` | white |
| soft | `brand-100`, `brand-200`, `brand-300` | `brand-700` |
| secondary | `secondary`, `ink-300`, `ink-400` | `secondary-foreground` |
| ghost | none, `ink-100`, `ink-200` | `ink-700` |
| danger | `danger-bg`, `danger-bg-hover`, `danger-border` | `danger-fg` |
| danger-solid | `danger-solid`, `danger-fg`, `danger-fg` | white |

- Sizes: 36 (`text-small`, side padding 16), 48 default (`text-body-sm`, 22), 56 (`text-legacy-body`, 28). Round icon buttons: 36, 48, 56.
- Keyboard focus is `shadow-button-ring`. Disabled is 40% opacity. A loading button is disabled and shows a spinner; an icon button shows the spinner alone.
- Hero quick actions: 56px circles (52px on a phone) with a `text-small` label below; the main one white with a `brand-600` icon, the others `brand-700`.
- **Input:** 48px, `radius-md`, 2px `input` stroke, side padding 16, label above in `text-small` 600. Focus: `brand-600` stroke with `shadow-focus-ring`. Error: `danger-solid` stroke, kept on focus, with an icon and a `danger-fg` line that says how to fix it. Disabled: `ink-100` fill, no stroke, `ink-500`. A select field leads with a 32px tint circle and ends with a chevron. Search is a round `ink-100` field.
- **Money input** (`MoneyInput`): an `ink-100` panel, `radius-lg`, padding 20; label, then the sign, a typeable amount (44px, 700) and ₫; white quick chips "+10k", "+50k", "+100k", "+500k" (44px on a phone, 36 on desktop); error line below. The transaction form adds a "Chi" and "Thu" pill toggle; "Thu" selected is `success-fg`. Text is read with the VND parser, so "500" is an error. The panel shows the focus ring while the amount has focus.
- **Tabs:** round track (`ink-bg`, or white on the page) with 5px padding; items 40px, side padding 18, 600; active `ink-900`. A list that does not fit scrolls sideways.
- **Filter chip:** 40px on desktop, 44px on a phone, `ink-100` with `ink-700`; selected `ink-900` with white. A count is a 24px round badge (white, or `ink-700` when selected); without it the padding is even.
- **Checkbox** 22px, `radius-xs`, 2px `ink-300`, checked `brand-600` with a white check. **Radio** 22px circle; checked is a 7px `brand-600` ring.
- **Switch:** track 44 by 26px, `brand-600` on and `ink-300` off, 20px white knob; its target is 44px.
- **Badge:** round pill, 22 to 28px, `text-caption` 700, a status or tint pair. Examples: "Đúng nhịp", "Sắp hết", "Vượt hạn mức", "AI" (blue), "Định kỳ" (violet in a status badge, neutral as a row tag), "Nháp" (`ink-200`). The unread count is `danger-solid`.

### F03 Finance cards

- **Hero (total assets):** `hero` fill, `radius-2xl` (`radius-xl` on a phone); label "Tổng tài sản" in `hero-label`, the amount, a white pill with the month's change and its arrow, quick actions, and on desktop the 12-month chart with "6T" and "1N".
- **Income and expense:** income on `success-bg`, expense on white. A round arrow badge, the amount, a detail line; expense has a 10px `ink-900` bar on `ink-100` for its share of income.
- **Jar tile:** the jar's tint pair as fill, `radius-lg`, padding 16 to 18; a 40px white icon circle and the percent; name, the remaining amount (20px), a note ("còn lại để tiêu", "sắp hết · 4 ngày" in `danger-fg`, "đã để dành đủ"); a 10px bar on white in the tint text color.
- **Wallet card:** 164px, `radius-lg`; one lead wallet on `ink-900`, others white; a 36px tint circle with initials, name and tag, balance (24px), note; a credit card adds an 8px bar of the limit used. No screen shows it yet.
- **Goal row:** progress ring (`AmountText` for saved, then "/ target"), name with a status pill ("Đúng hạn" success, "Cần góp thêm" warning), and a note. Rows are divided by 2px `ink-100`.
- **AI item card:** see S02. Confidence reads "Chắc chắn N%", "Khá chắc N%" (warning ring), or "Cần bạn xác nhận" (danger ring, amount "?").
- **Suggestion:** `warning-bg` card; 48px white icon circle, title, one sentence, a `warning-fg` button and a white "Để sau".

### F04 Lists, tables, filters

- The list is the main form, on phones and narrow columns. A table is only for wide screens where columns are compared.
- **Day group:** header with the day (`text-legacy-body`, bold) and its total (`text-small`, `ink-500`).
- **Row:** 64px; 44px tint circle; title 15px 600 with an optional 20px tag ("AI" blue, "Định kỳ" neutral); sub line "Category · Wallet · time" in 13px; amount right, 700. A transfer amount is muted and unsigned.
- **Table:** header 40px on `ink-50`, `radius-md`, caption text; rows 60px. A selected row is `brand-50` with `radius-md`; a bulk action bar is a dark pill floating at the bottom center ("2 đã chọn", danger-solid "Xóa"). On a phone, swiping a row left reveals edit (`ink-900`) and delete (`danger-solid`) circles on `danger-bg`.
- **Filters are chips:** on desktop in the toolbar above the list; on a phone in a bottom sheet "Bộ lọc" with "Đặt lại", chip groups ("Thời gian", "Loại", "Danh mục"), and a fixed 56px button "Xem N giao dịch".
- **Date range picker:** preset chips ("7 ngày", "Tháng này", "Tháng trước", "Tùy chọn"), a month header with round arrows, a Monday-first grid "T2" to "CN" of 44px cells; both ends are 40px `brand-600` circles, the range a `brand-100` band rounded at its ends; footer with the range, its length, and "Áp dụng".

The table, chips, and rows are in the product; multi-select, swipe, the filter sheet, and the range picker are not built.

### F05 Feedback and states

- **Toast:** `ink-900`, `radius-lg`, `shadow-legacy-overlay`, 420px from the `sm` breakpoint, 16px side margins below it. A 36px tone circle (success `brand-600`, AI `ink-800` with `brand-300`, error `danger-solid`), title 600, second line `ink-400`, action pill on `ink-800` (44px below `lg`), close button, and a 3px `brand-400` countdown bar with "Hoàn tác". A compact toast is a 40px pill with a check.
  - Closes after 4 s, or 8 s with "Hoàn tác"; paused by hover or focus. An error does not close itself and always has an action. At most 3, newest at the bottom; a swipe right dismisses.
  - Below `sm`, a self-closing toast has no close button; an error has a 44px one.
  - Place: bottom center, 24px up from `sm`, 104px up below it (above the bottom bar). While a modal dialog or sheet is open, at the top: 16px down below `sm`, else 24px ([ADR-027](decisions/ADR-027-toast-placement-and-key-hints.md)).
- **Inline notice:** stays in the page on a tint (`brand-100`, success, warning, danger), `radius-lg`; 40px white icon circle, title 15px 700, text, a solid action in the tone and a white second action, optional close.
- **Dialog** (confirm): 400px or the screen minus 32px, `radius-2xl`, centered; 64px danger icon circle, title 22px, text, full-width 52px buttons stacked, destructive first, "Hủy" in `secondary`. A confirm dialog has the `alertdialog` role, ignores outside clicks, and opens focused on cancel.
- **Sheet:** from the bottom, 400px or full width, top at least 64px down, `radius-2xl` top corners, a 40 by 5px `ink-300` handle, title with a round close button, one 52px primary button at the end. Long forms use 460px. Dialog and sheet share `scrim`.
- **Empty, not found, error** (`EmptyState`): white card, at least 340px, centered; 96px tone circle holding a 56px white one (brand for empty, neutral for no results, danger for error); title, one line, one 44px action (primary, `secondary` for "Xóa bộ lọc", dark for "Thử lại"), optional code such as "Mã lỗi FT-503".
- **Loading:** skeleton blocks in `ink-200` in the shape of the content, with an accessible label. Each data region loads and fails by itself, with "Thử lại". Error format: [ADR-008](decisions/ADR-008-api-error-contract.md).

### F06 Charts

- The number comes first: each chart card opens with the main figure (30 to 40px) and a comparison chip.
- Line: 3px, round, area fill at 12%. Bars: 22px wide, fully round. Grid: 2px horizontal `ink-100` lines only (`ink-200` for the base), no vertical axis, no dashes.
- Tooltip: dark pill or box on `ink-900`, small gray label, bold white figure. The inspected column gets an `ink-50` ground.
- Month labels on a light background are `ink-500` ([ADR-039](decisions/ADR-039-overview.md#the-screen-5d)). Range control: pills "6T", "1N", "Tất cả".
- Proportions: segmented bar 28px, 4px gap, `radius-xs`, each segment at least 12px wide, with a two-column legend of dot, name, short amount, percent; one column where narrower than 400px. The compact form in rows, tiles, and previews is 10 to 12px with 3px gaps and 4px corners.
- Category colors by name: "Ăn uống" `chart-1`, "Di chuyển" `chart-2`, "Mua sắm" `chart-3`, "Hóa đơn" `chart-4`, "Giải trí" `chart-5`, "Học tập" `chart-6`, "Sức khỏe" `chart-7`, others a free color in category order, the rest "Khác" in `chart-other` ([ADR-039](decisions/ADR-039-overview.md)). Income in a two-series chart is `success-border`, spending `brand-600`.
- Budget against plan: 14px bar on `ink-100`, a 3px `ink-900` pace marker, fill by status, status pill and "spent / plan".

### F07 App shell and command palette

[ADR-047](decisions/ADR-047-redesign-app-shell.md). The widths are those of "Layout of the redesign". The shell stands in `RedesignScope`; the screen inside it does not until its part.

**Sidebar (from 1280px).** 248px, `surface` with a `border` stroke at its end, the height of the window, padding 18 above, 12 at the sides, 16 below. The app icon at 32px, "FinTrack", and a 28px button that folds the sidebar. The workspace: a `surface-2` box with a stroke and `radius-icon`, a 24px `primary-soft-strong` tile with its initial, "Không gian" over its name. Two groups under `text-overline` headings: "Tài chính" (Tổng quan, Giao dịch, Ngân sách, Mục tiêu, Nợ, Định kỳ) and "Cài đặt" (Nhà cung cấp AI, Thông báo). Entries 38px, `radius-control`, 18px icon, `text-2`; the current one `primary-soft` with `primary` 600 and a 3px bar at the edge of the window. At the foot, over a line, the user block: a 32px avatar, name, email, and a chevron.

**Rail (768 to 1279px, or folded).** 72px: the icon, a button that opens the sidebar where there is room, the six "Tài chính" entries as 44 by 40px icons of 19px with their names as titles, and the avatar at the foot.

**Account menu.** A header with a 36px avatar, name, and email; "Cài đặt"; "Đăng xuất" under a line. "Quản lý ví" and the setting "Giao diện" are closed.

**Row above a screen.** No screen draws it any more: each screen has a header of its own ([ADR-048](decisions/ADR-048-redesign-overview.md) to [ADR-055](decisions/ADR-055-redesign-notifications.md)), and only the overview has the bell from 768px. The row that stood there (search, the bell, and below 1024px "Thêm giao dịch"; on a phone an avatar, search, and the bell) is removed in the cleanup run. The bell is a stroked square with a 7px `warning` dot while anything is unread.

**The list behind the bell** ([ADR-055](decisions/ADR-055-redesign-notifications.md); rules in [ADR-038](decisions/ADR-038-notifications.md)). From 768px a 520px dialog with "Cảnh báo ngân sách và nhắc hạn trả nợ" under "Thông báo"; below, a bottom sheet. Chips "Tất cả" and "Chưa đọc" with counts ("Chưa đọc" off at 0). Rows over lines: a 36px tile (a card for a debt, a pie for a jar), `warning-soft` while unread and `surface-2` once read; title 14px, 700 unread and 600 read; text 13px; time 12px, "Hôm nay · HH:mm" today; an 8px `primary` dot while unread. At the end "Cài đặt thông báo": a ghost button over a line from 768px, a full-width button below. Empty: a 52px `primary-soft` bell tile, "Không có thông báo", and its line; loading: row placeholders; a failed read says so with "Thử lại".

**Phone bar (below 768px).** `surface` with a line above, padding 8 and 28 below: "Tổng quan", "Giao dịch", a 56px `primary` add button in a 4px ring of the ground with `radius-fab` and `shadow-add`, raised 30px, "Ngân sách", "Mục tiêu" (also for "Nợ"). Tabs have a 22px icon over an 11px name; the current one `primary`, the others `text-muted`. A tap on add opens the transaction form, a hold quick add. Sub-pages (S07, notification settings, recurring rules, one goal, one debt) have neither the bar nor the row, but their own header.

**Command palette.** Opens with ⌘K, Ctrl+K (from 768px), or a search button. A 600px panel near the top, `radius-card`. A 52px head with a `primary` search icon, the field "Tìm màn hình hoặc gõ khoản chi", and an "Esc" key, on a phone a close button. Text with an amount shows a `primary-soft` preview with a faint `primary` stroke: a 32px `primary` icon box, "Thêm giao dịch", who read the text ("Bộ quy tắc đã hiểu câu bạn gõ"), a key "↵ Lưu" or "↵ Kiểm tra", and the values (amount, category, wallet, date); chosen, it has a halo. "Màn hình" and "Thao tác" rows are 44px with a 28px icon box and a 15px icon; the chosen one is `primary-soft` with a chevron. From 768px a line of keys closes it. "G" then "T" opens transactions.

## Screens

S01 to S09 describe the screens; each says what of it is redesigned.

### S01 Overview

Redesigned ([ADR-048](decisions/ADR-048-redesign-overview.md)). Each block loads and fails by itself ([ADR-039](decisions/ADR-039-overview.md)), saying "Đang tải…", or "Không tải được khối này" with "Thử lại", under its title. Blocks are cards with a 15px title and a line under it.

**From 768px**
- Header: the date over the greeting (`text-h1`); the current month, "Tùy chỉnh", the search field, the bell, "Nhập AI", primary "Thêm giao dịch".
- "Tổng tài sản · N ví", the total (`text-display`), and the month's net in a badge. A card for each wallet, 148px, two to a row or four from 1280px, with placeholders of the same size while they load: a solid fill by type, two faint circles, the initial in a 26px box, name, type badge, balance.
- Four figure cards, two to a row or four from 1280px: label and a 28px icon box, the figure (`text-amount`), a badge or a note. "Thu", "Chi", "Ngân sách còn lại", "Nợ còn lại".
- Main column: the chart of total assets with "6T" or "1N" and a floating label on a month; "Giao dịch gần đây" with "Xem tất cả", the chips "Tất cả", "Chi", "Thu", "Chuyển ví", column heads, and up to six rows under a gray bar for each day; "Mục tiêu & quỹ", up to three rows with a 30px icon box, a status badge, amounts, and a 6px bar.
- Side column, 352px from 1280px and under the main one below: one suggestion on `warning-soft`; "Sắp đến hạn" with a date tile for each payment and their total; the budget card (what is spent on a gray panel, a row for each jar with a bar, the even-pace mark, and the pace in words, and the legend of the mark), or the offer of a plan; "Chi theo danh mục" with a 10px bar of parts and a row for each in its category's tint.

**Below 768px**
- The band on `band` with 28px lower corners: the avatar (account menu), greeting over name, 44px search and bell; the total and the month's net; "Nhập AI", "Chuyển ví", "Định kỳ" on 52px tiles.
- Wallet cards of 248 by 136px, swiped, with dots, overlapping the band by 44px.
- "Tháng này" with the month, the two month cards; the suggestion; the budget card ("Cả 6 lọ"); today's rows; "Xem thêm" rows for categories (with the bar), goals, and upcoming that open in place; "Chọn mục hiện trên Tổng quan".

"Tùy chỉnh" is a 460px dialog from 768px, with "Khôi phục mặc định" and "Xong", and a bottom sheet below. It switches six blocks: budget, transactions, suggestion, categories, goals, upcoming. With nothing in the side column, the main one takes the width.

### S02 AI quick add

Redesigned ([ADR-054](decisions/ADR-054-redesign-ai.md)). Opened by "Nhập AI", the palette, or a long press on Add. Rules: [ADR-017](decisions/ADR-017-quick-add-screen-deviations.md), [ADR-023](decisions/ADR-023-quick-add-ai-states.md), [ADR-031](decisions/ADR-031-pending-items.md), [ADR-027](decisions/ADR-027-toast-placement-and-key-hints.md), [ADR-021](decisions/ADR-021-ai-parse-chain.md).

**Head.** A 40px `primary` tile (12px), "Nhập nhanh bằng AI" (18px), under it a 7px `text-muted` dot and the chain in words ("{first} · dự phòng: {next or bộ quy tắc}", or "Đang dùng bộ quy tắc"; the description while the list is unread), and close.

**From 768px:** a 760px dialog on `bg`, 20px corners, padding 20, gap 16.
- Sentence field: `surface`, 12px corners, stroke, `primary` stroke and halo on focus, at least 120px, text 16px 600; the off badges "Giọng nói · sắp có" and "Quét hóa đơn · sắp có"; the hint button "{⌘|Ctrl} ↵ để phân tích" with the keys in caps.
- Before a result: "Gõ thử" sample pills, the no-provider card, "Phân tích".
- Result: "N khoản đã nhận ra", a `surface-2` badge with who read it and the seconds, "Phân tích lại"; item cards two in a row; the checkbox "Ghi nhớ cách tôi sửa để lần sau đoán đúng hơn"; a bar (12px) with "Tổng chi", "+N khoản chờ chọn", "Hủy", "Lưu N khoản đã chắc" (secondary, only when some wait), and "Lưu N giao dịch".

**Below 768px:** a bottom sheet on `bg` with the head.
- Input view: field, samples (44px), "Phân tích" at the bottom.
- Result view: back, count, who read it; items with those needing confirmation first; the checkbox; at the bottom "Lưu N khoản" and "Lưu cả N", or one "Lưu N giao dịch · −{chi}".
- After saving: new rows are tinted, with an 8 s undo toast.

**Item card.** `surface`, stroke, `radius-card`, padding 14: a 36px tint tile, title, "từ “…”", the amount (16px, press to type), a 30px remove button (44px on a phone), except on the only item. Chips of 30px, `radius-icon-sm`, over the platform's own picker for category, wallet, and date; one with nothing chosen is `warning-soft`; the confidence badge ends the row. Under a line: for a split, "Chia N người · tổng …" and "Phần của bạn được ghi là khoản chi"; a question with its answers as chips (44px on a phone) and the helper line. The cards of "Cần xác nhận" on S03 are the same, with "Lưu giao dịch".

**States:** parsing shows a card with "Đang phân tích…", the provider, a 4px progress bar and two skeleton rows, with the field still editable and one parse at a time. When every provider fails, a warning notice with "Thử lại AI" and "Dùng kết quả này" stands above the items. No provider: a card "Chưa kết nối AI" with "Thêm nhà cung cấp AI". A failed read or parse is said on `danger-soft` with "Thử lại". An edited sentence: "Câu đã sửa. Kết quả bên dưới là của câu trước." A save without an answer locks the items and allows only the same save again.

### S03 Transactions

Redesigned ([ADR-049](decisions/ADR-049-redesign-transactions.md)).

**From 768px**
- Header: "Giao dịch" (`text-h1`) over "{month} · N giao dịch trên N ví"; "Định kỳ", the month picker, primary "Thêm giao dịch".
- Three cards, padding 18: "Thu", "Chi", "Chênh lệch"; label, the figure (`text-amount`), a count or "Chưa tính N lượt chuyển ví".
- "Cần xác nhận" when items wait: heading, a `warning-soft` count badge, a line, and the S02 item cards in two columns ([ADR-031](decisions/ADR-031-pending-items.md)).
- A card: the chips "Tất cả", "Chi", "Thu", "Chuyển ví" with counts, the 180px search field, "Lọc", the applied filters, then the table. Columns: flexible, 116, 48, 110px; heads in uppercase; a gray bar for each day with its count and net; rows of at least 58px with a 36px icon box, title and "AI" or "Định kỳ" badge over category and note, the wallet after a square in its type's color, time, amount. The chosen row is `primary-soft`.
- From 1024px a chosen row opens a 340px card beside the table: "Chi tiết giao dịch", close, a 56px icon box, title, a 30px amount, badges for source and kind, rows "Danh mục", "Ví", "Thời gian", "Chia tiền", "Ghi chú", then "Sửa" and a soft danger "Xóa".

**Below 768px**
- The month over "Giao dịch" (24px), 44px search and bell; the month picker and "Định kỳ".
- The cards "Thu" and "Chi" (18px figures); "Cần xác nhận" in one column; the chips with "Lọc"; one card of rows under day lines: title over category and wallet, amount over time.
- Below 1024px the detail covers the screen: 44px "Quay lại" and edit around "Chi tiết giao dịch", the same block on a card, 44px "Sửa" and "Xóa giao dịch".

**Form.** A 520px dialog from 768px, a bottom sheet below: the kind as a segmented control, the money field in a stroked panel, "Tên giao dịch", "Danh mục" and "Ví" (or "Từ ví" and "Đến ví") as selects with an icon or a color square and each wallet's balance, "Ngày" and "Giờ" as pickers, "Ghi chú", "Hủy" before the save button.

**States.** Placeholders of the cards, then of the list card, whose search field already stands. A failed read replaces the cards and the list with "Không tải được giao dịch" and "Thử lại". A kind or a filter that leaves nothing says "Không có giao dịch thuộc nhóm này" with "Xem tất cả". An empty month: see S08.

Selecting several rows is drawn and not built.

**Recurring rules** (`/transactions/recurring`, redesigned, [ADR-050](decisions/ADR-050-redesign-recurring.md); rules in [ADR-035](decisions/ADR-035-recurring-rules-screen.md)).
- From 768px: the way "Giao dịch" › "Giao dịch định kỳ", title and line; the search field and primary "Thêm lịch định kỳ". A card with "N lịch định kỳ", the chips "Tất cả", "Đang chạy", "Tạm dừng" (with its count), and rows: 36px icon box, name over schedule and wallet, why it is paused on `warning`, the amount over "Lần tới dd/mm/yyyy" or a 20px badge. "Cách hoạt động" is a 340px card beside it from 1024px and under it below.
- Below 768px, a sub-page: back, title (17px), primary add; the count, the chips, one card of rows, and "Cách hoạt động" as a `primary-soft` callout with a faint `primary` stroke, `radius-notice`, and a 30px icon box.
- Form: a 520px dialog or a bottom sheet: kind, money field, name, "Danh mục" and "Ví", "Lặp lại" and "Sau mỗi" with its unit, "Ngày trong tháng" and "Bắt đầu từ", "Kết thúc" with "Ngày kết thúc", "Ghi chú"; in an edit a row "Tạm dừng" or "Tiếp tục" and a soft danger "Xóa lịch"; "Hủy" before the save button. Removal asks in the alert dialog.
- States: placeholders of the count, chips, and rows; a failed read replaces the list with its words and "Thử lại"; an empty list uses the empty state; a member reads a note and rows that do not open.

### S04 Budget

Redesigned ([ADR-051](decisions/ADR-051-redesign-budget.md)). Rules: [ADR-032](decisions/ADR-032-budget-slice-1.md), [ADR-040](decisions/ADR-040-budget-automation-rules.md).

**From 768px**
- Header: "Ngân sách" (`text-h1`) over "Kỳ dd/mm – dd/mm · {method}" (and "kỳ đã chốt"); the method switch "6 chiếc lọ", "50/30/20", "Phong bì", "Zero-based" in the look of a segmented control with 28px buttons, one Tab stop each; the search field; below 1024px "Thêm giao dịch", whose hold opens quick add. There is no bell.
- Summary card: "Còn lại kỳ này" (30px) with "… ₫/ngày · còn N ngày"; "Thu nhập", "Đã chi", and "Chưa phân bổ" for zero-based (18px); a 22px badge for the plan and "Nhịp N% · ngày N/N"; for ratio methods a 10px strip of parts, 3px apart, over a wrapping line of color square, name, share, and limit.
- Pace note on `primary-soft` with a faint `primary` stroke, `radius-notice`: a 30px icon box, "Nhịp là gì?", and today's share of the period. A failed write stands under it on `danger-soft`, "Đã chốt kỳ…" on `success-soft`.
- Jar cards, three in a row from 1024px and two below, padding 18: a 32px tile with the jar's icon, name, a 20px badge ("Trong nhịp", "Nhanh hơn nhịp", "Vượt kế hoạch", "Để dành"); the amount spent (20px) beside "/ limit"; a 6px bar with a 2px pace mark; the pace line and "… ₫/ngày". The tile, bar, and line follow the state. A jar to set aside is `success`, has no mark, and reads "Lọ để dành · đã đủ" or "chưa đủ".
- Envelopes are rows inside their jar: name, "spent / limit", bar, pace line, "Bù từ Khác" when a cover is possible, and "Sửa hạn mức", which opens the field in place. A jar with a hand-set limit has "Sửa hạn mức" under a line.
- A cover asks in the alert dialog "Bù … ₫ cho … từ …?" with "Huỷ" and "Xác nhận bù".
- "Chưa phân loại": a card of rows of at least 44px.
- "Quy tắc tự động" (open period only; rows of at least 60px: payday split, the link to the 85% alert, leftover; the owner's offer on `success-soft` with "Chuyển tiền dư") and "Thiết lập kỳ" (rows of at least 48px with a 30px icon box and a chevron), side by side from 1024px.
- Each row of "Thiết lập kỳ" and "Chuyển tiền dư" opens a 520px dialog: the start day; a dropdown for each expense category, saved as it changes; name, money field, "Thuộc lọ", and the checkbox "Khác"; the six shares with "%"; "Ngày trong kỳ". "Chuyển tiền dư" has the money field with "Tối đa … ₫", "Từ ví", and "Về ví". A setting closes when its write goes through and keeps a failure inside.

**Below 768px**
- The period line over "Ngân sách" (24px), 44px search and bell, no avatar; the switch scrolls sideways.
- The summary with its three figures in a row; the pace note; every jar card open in one column; "Chưa phân loại"; "Quy tắc tự động"; "Thiết lập kỳ"; the phone bar.
- Settings and "Chuyển tiền dư" are bottom sheets, with their text over the fields.

**States.** The header and the switch (off) stand while loading, over placeholders of the summary, the note, and three cards. A failed read replaces them with its words and "Thử lại". The rules, the categories, and the wallets each load and fail by themselves.

### S05 Goals and funds

Redesigned ([ADR-052](decisions/ADR-052-redesign-goals.md)). Rules: [ADR-036](decisions/ADR-036-goals-and-funds.md). Members read; only the owner sees writing controls.

**From 768px**
- Header: "Mục tiêu & quỹ" over a line on the auto-contribution day; the search field; below 1024px "Thêm giao dịch", whose hold opens quick add; "Tạo mục tiêu". There is no bell.
- The fund card, padding 22: "Quỹ khẩn cấp · đủ sống x / n tháng" (a link to the fund), the amount (`text-display`), the target and the average; a 96px ring; an 8px `success` bar on `surface-3`; "Góp thêm", "Rút ra", "Sửa mục tiêu", and the projected month in a `success-soft` badge.
- "Tổng đang để dành" and "Tự góp mỗi tháng" (24px) with a count, in a 300px column from 1024px and side by side under the fund below it.
- Goal cards, two in a row and four from 1280px, padding 18: a 36px tile in the goal's tint, a 20px badge ("Cần góp thêm" on `warning-soft`, else `success-soft`); a 64px ring beside name (a link over the card), amount, "/ target"; rows "Hạn" and "Cần mỗi tháng"; "Tự góp 800k · ngày N" or "Chưa đặt tự góp" with the switch.
- "Góp gần đây": rows with a 34px tile (`success-soft` in, `surface-2` out), "Góp vào …" or "Rút từ …", kind, wallet, day, and the signed amount. Beside it from 1024px, in 380px, the suggestion on `warning-soft` with "Tăng tự góp" and "Lùi hạn".

**Below 768px**
- "Mục tiêu" (24px) with 44px search, bell, and add; the segment "Mục tiêu & quỹ" and "Nợ" (a `surface` pill, the current one `primary-soft`).
- The fund card (28px amount, 72px ring) with "Góp thêm" and "Rút ra"; goals as rows of at least 72px in one card: 52px ring, name, "saved / target", "Hạn mm/yyyy", badge; "Góp gần đây". No totals, no suggestion.

**One goal** (`/goals/{goalId}`)
- From 768px: the way "Mục tiêu & quỹ" › name, the name, "Mục tiêu có hạn" or "Quỹ khẩn cấp"; the search field, "Sửa", "Rút ra", "Góp thêm". A card with a 140px ring, name, amount (30px), "trên … · hạn …", and a badge; a card of rows "Tự góp", "Lấy từ", "Giữ tiền ở", "Cần để kịp hạn" (the fund: "Chi trung bình"). Beside them from 1024px, in the rest of the width: for a goal behind, the callout "Cần góp thêm để kịp hạn", and "Góp gần đây" with this goal's transfers among the latest ones.
- Below 768px, a sub-page: back, name (17px), edit; the two cards, "Góp gần đây", and 44px "Rút ra" and "Góp thêm". No callout.

**Forms.** A 520px dialog from 768px, a bottom sheet below.
- Goal: name; five looks as 44px tiles, the chosen one ringed in `primary`; the money field; "Tháng hạn" and "Năm hạn" (the fund: "Số tháng chi tiêu"); "Giữ tiền ở" with "Ví mới", and for it "Số đã có", "Tên ví mới", "Loại ví"; a `surface-2` panel with the switch "Tự góp" and, on, "Mỗi tháng" (with "Đủ để kịp hạn mm/yyyy"), "Ngày", "Lấy từ ví". An edit has a soft danger "Xóa mục tiêu", which asks in the alert dialog.
- "Góp thêm" and "Rút ra": a segment between the two, the money field, "Từ ví" and "Về ví" with the goal's own side fixed, "Hủy" and "Góp" or "Rút".

**States.** The header and the phone's segment stand while loading, with writing buttons off, over placeholders in the loaded order. A failed read says so with "Thử lại". Wallets that fail to read are said inside a form and under the rows that name them. An empty screen offers the fund with six months of the average spending, and on a phone "Tạo mục tiêu khác".

### S06 Debts

Redesigned ([ADR-053](decisions/ADR-053-redesign-debts.md)). Rules: [ADR-037](decisions/ADR-037-debts.md). Members read; only the owner sees writing controls.

**From 768px**
- Header: "Nợ" (`text-h1`) over "Trả theo chiến lược {X} · cập nhật số dư từ sao kê mỗi tháng"; the search field; below 1024px "Thêm giao dịch", whose hold opens quick add; "Thêm khoản nợ". There is no bell.
- Total card: "Tổng dư nợ · N khoản", the amount (30px), this month's payments in a `success-soft` badge, "Hết nợ dự kiến mm/yyyy"; a `surface-2` tile (12px) for each debt still owed, two in a row and three from 1024px: an 8px color square, name (a link over the tile), amount, "28%/năm · ưu tiên #1" or the due day; the projection chart; "Trả tối thiểu / tháng" and "Lãi còn phải trả".
- Beside it from 1024px, in 340px, and under it in two columns below: the next payment on `warning-soft` ("{tên} đến hạn dd/mm · còn N ngày", "Ghi nhận đã trả", "Nhắc tôi"), and "Trả thêm mỗi tháng" (22px) with what it saves and "Đổi số tiền".
- "Chiến lược trả nợ": the saving in `success`; two option cards, `radius-notice`, the chosen one `primary-soft` with a 2px `primary` border, a filled radio, and "Đang dùng"; each with its description, "Hết nợ", "Tổng lãi", and numbered order chips.
- "Các khoản nợ" from 1024px, a table: a 24px rank square (first `primary`), a 36px tile, name over kind and limit or lender, rate (the highest on `danger`) over "/năm", the share used or paid over a 6px bar, "Tối thiểu · hạn", amount. Below 1024px, rows: tile, name over rate and rank or due day, amount, bar. Paid debts last, "Đã trả xong", no rank.
- A card's bar takes the color of its look, a loan's is `success`; tracks are `surface-3`.

**Below 768px**
- "Nợ" (24px) with 44px search, bell, and add, no avatar; the segment "Mục tiêu & quỹ" and "Nợ".
- The total card without tiles; the next payment; "Chiến lược" with a two-way segment, the saving sentence, and a row "Trả thêm mỗi tháng · … ₫"; the rows in one card; the phone bar.

**One debt** (`/debts/{debtId}`)
- From 768px: the way "Nợ" › name, the name, "{kind} · ưu tiên #N theo {X}" or "{kind} · Đã trả xong"; the search field, "Sửa", and while something is owed "Ghi nhận đã trả". A card, padding 22: a 48px tile, "Dư nợ", the amount (28px), an 8px bar, the share, and the rate; a card of rows "Trả tối thiểu", "Ngày đến hạn", "Ngày sao kê" or "Bên cho vay", "Trả kỳ trước". Beside them from 1024px, in the rest of a 380px column: the next payment and the callout "Ưu tiên số N theo {X}" on `primary-soft`.
- Below 768px, a sub-page: back, name (17px), edit; the two cards, the priority callout, and a 44px full-width "Ghi nhận đã trả". No payment callout.

**Forms.** A 520px dialog from 768px, a bottom sheet below. Looks: card peach, vehicle mint, book violet, gift pink.
- Debt: for a new one a segment of the three kinds; name; the four looks as 44px tiles, the chosen one ringed in `primary`; the fields of the kind, money with a "₫" suffix; "Dư nợ hiện tại"; "Lãi suất (%/năm)" and "Trả tối thiểu"; "Ngày sao kê" and "Ngày đến hạn" ("Linh hoạt" for a personal loan). An edit has a soft danger "Xóa khoản nợ", which asks in the alert dialog.
- "Ghi nhận đã trả · {tên}": the money field with "Tối đa … ₫", "Trả từ ví", for a loan "Danh mục chi", a note on `primary-soft` about what the payment writes, "Hủy" and "Ghi nhận".
- "Trả thêm mỗi tháng": the money field, then "Hiện tại" and "Nếu trả thêm", each "Hết nợ mm/yyyy".

**States.** The header and the phone's segment stand while loading, with writing buttons off, over placeholders in the loaded order. A failed read says so with "Thử lại". Wallets and categories that fail to read are said inside a form, with "Thử lại".

### S07 Settings and AI providers

Redesigned: the AI providers ([ADR-054](decisions/ADR-054-redesign-ai.md)) and the notification settings ([ADR-055](decisions/ADR-055-redesign-notifications.md)). Rules: [ADR-019](decisions/ADR-019-ai-provider-calls.md), [ADR-020](decisions/ADR-020-ai-providers-screen.md), [ADR-021](decisions/ADR-021-ai-parse-chain.md), [ADR-023](decisions/ADR-023-quick-add-ai-states.md), [ADR-024](decisions/ADR-024-ai-monthly-figures.md), [ADR-026](decisions/ADR-026-provider-empty-wallet.md). The status words of a last call are listed in ADR-020.

**From 768px**
- Header: the way "Cài đặt" › "Nhà cung cấp AI", the title, a line; the search field; below 1024px "Thêm giao dịch", whose hold opens quick add; "Thêm nhà cung cấp" (at 5: off, "Tối đa 5 nhà cung cấp"). There is no bell and no settings card.
- Three figure cards (22px): parses of the month, correct without edits, average time.
- The failure notice on `danger-soft` with "Cập nhật key" or "Sửa".
- "Thứ tự dự phòng khi nhập nhanh": draggable `surface-2` tiles (12px) with a grip, a number, the name, and a status badge, arrows between, wrapping; the rule engine last, no handle; the explanation under it.
- "Nhà cung cấp đã thêm" with "Đang dùng N trên tối đa 5 nhà cung cấp": rows of at least 72px with a 40px letter tile tinted by protocol (Gemini sky, OpenAI-compatible violet, Anthropic peach), name and status badge, "{protocol} · {model} · •••• {last4} · {URL}", the switch, "Kiểm tra", and edit.

**Below 768px**
- Sub-page header with back, title (17px), and a 44px add; the line; one card "Tháng N" with three figures; the failure notice; "Thứ tự dự phòng" ("Giữ và kéo") as rows, the explanation, "Đã thêm · N/5" rows that open the form. No bottom bar.

**The form** opens by `?provider=` as a 520px dialog or a bottom sheet: "Chuẩn API" segments "OpenAI", "Anthropic", "Gemini"; name; base URL with its hint; API key (reveal button, no autofill) beside the model, each on its own line when a key is stored; "Độ sáng tạo" (hidden for Anthropic) and "Chờ tối đa"; in an edit "Bật" and a soft danger "Xóa nhà cung cấp", which asks in the alert dialog; the test result on `success-soft` or `danger-soft`; the key and free-text note; "Kiểm tra kết nối", "Hủy", and save.

**No profile:** the figures, a card "Chưa kết nối AI" with "Thêm nhà cung cấp", and from 768px three step cards. **States.** The header stands while loading, with add off, over placeholders in the loaded order. The list and the figures fail by themselves, each with "Thử lại".

**Notification settings** (`/settings/notifications`; rules in [ADR-038](decisions/ADR-038-notifications.md))
- From 768px: the way "Cài đặt" › "Thông báo", the title, "Chọn điều FinTrack báo cho bạn trong ứng dụng và qua email.", the search field, below 1024px "Thêm giao dịch". There is no bell and no settings card.
- Below 768px, a sub-page: back, "Thông báo" (17px), the line. No bottom bar.
- A column of at most 720px: while the address is unverified, a `warning-soft` note "Email chưa được xác thực" naming the address; a card for each type: title, description, and rows of at least 52px with a 16px icon, "Trong ứng dụng" or "Email", and the switch.
- Placeholders of the two cards while loading; a failed read says so with "Thử lại". Switches are off while a change is sent.

### S08 First run

Each empty screen has one main next step and a short plain explanation. Neutral wording; no celebration of having no data.

**Budget setup** (redesigned, [ADR-051](decisions/ADR-051-redesign-budget.md); rules in [ADR-032](decisions/ADR-032-budget-slice-1.md))
- From 768px: "Thiết lập ngân sách" over "Chọn cách chia thu nhập. Đổi được bất kỳ lúc nào, dữ liệu chi tiêu giữ nguyên.", the search field, primary "Bắt đầu với {method}".
- Income card: "Thu nhập mỗi tháng", where the figure came from, and the money field (340px).
- Method cards, `radius-card`, padding 18, in four columns from 1024px, two from 768px: an 18px radio, name, "Khuyên dùng" on the six jars, description, an 8px strip of parts, "Hợp với: …". The chosen card is `primary-soft` with a 2px `primary` border.
- "Xem trước · {method} với {income}", a 200px field "ngày bắt đầu kỳ", and tiles with a color mark, name, amount, and share "mỗi tháng", six in a row from 1024px, three from 768px, two below.
- On a phone the line over the title is "Chọn cách chia thu nhập", the cards stand in one column, and the start button is full width and sticks above the bar.

**No transactions** (redesigned, [ADR-049](decisions/ADR-049-redesign-transactions.md); also on the overview): one card, centered: a 52px `primary-soft` icon box, "Chưa có giao dịch nào", one explanation, primary "Thêm giao dịch", a quick-add field of at most 420 by 48px "Gõ thử: cf 35k momo" with a `primary` stroke and halo, sample chips, and the line "Nhập sao kê ngân hàng" with "Sắp có".

**No debts** (redesigned, [ADR-053](decisions/ADR-053-redesign-debts.md); rules in [ADR-037](decisions/ADR-037-debts.md)): one card, centered: a 52px `primary-soft` icon box, "Không có khoản nợ nào", one explanation, primary "Thêm khoản nợ", and from 768px the chips "Thẻ tín dụng", "Vay trả góp", "Vay cá nhân", which open the form of that kind. A member reads words only. Recurring rules use an empty state too ([ADR-035](decisions/ADR-035-recurring-rules-screen.md)); the goals offer their fund instead (S05).

### S09 Sign-in, sign-up, and email verification

Redesigned ([ADR-056](decisions/ADR-056-redesign-auth.md)). `/sign-in`, `/sign-up`, and `/verify-email` stand outside the shell, on `bg`; a session leads to the overview.

**From 1024px.** Two columns at least the height of the window. The panel, on `band` with `radius-sheet`, 16px from the edges, padding 48: the app icon at 40px beside "FinTrack"; "Gõ như nhắn tin, sổ chi tiêu tự cập nhật." over a line, up to 440px wide; "© {year} FinTrack" at the foot; two circles of 420 and 360px in `band-glow` and `band-glow-soft`. Beside it, a 560px column with the screen in the middle, up to 400px wide.

**Below 1024px.** One column, up to 400px wide and centered, padding 32 above and below and 20 at the sides, from the top: the app icon at 36px beside "FinTrack", then the screen. No panel.

**A screen.** The title (`text-h1`; 28px from 1024px) over a line, and 28px under them the form, 16px between its parts: fields, a 44px full-width main button, and a line with the way to the other screen, whose link is at least 44px high. Below 768px fields are 44px high.

**Callout.** `radius-notice`, padding 14 and 16, a stroke at 30% of its tone, a tile on `surface`, a title in 14px 600, and what follows in 13px.
- Danger (`danger-soft`, a 30px tile): a failed sign-in, sign-up, or resend, with the product's message; after an unverified sign-in it holds the underlined "Gửi lại email xác thực". On `/verify-email` with an error, the message of the link's error code over "Nhập email để nhận liên kết mới.".
- Primary (`primary-soft`, a 32px tile): "Đã gửi tới {email}" on "Kiểm tra hộp thư của bạn", over "Mở liên kết trong email để xác thực rồi đăng nhập.", then a secondary resend button and "Quay lại đăng nhập".
- Success (`success-soft`, a 32px tile): "Xác thực thành công" on "Email đã được xác thực", over its line, then "Đăng nhập" in the look of the primary button.

**States.** While the session is read, `/verify-email` says "Đang kiểm tra xác thực" over placeholders of a callout and a button. A sending button spins. Long addresses wrap.

Remember me, "Quên mật khẩu?", the forgot and new password screens, and the eye in a password field are drawn and not built.

## Verification checklist

- The screen matches its section here, and the component patterns it uses, at 1440px and 390px; a redesigned screen does so in Light and Dark. Deviations are recorded in an ADR.
- Colors come from tokens in `packages/ui/src/theme.css`; font sizes and radii come from the tokens or the lists above. A redesigned screen uses no token of screens not yet redesigned.
- Every rule for every screen, and every rule of the screen's set, is met, apart from the exceptions that the rule names or that an ADR records.
- UI copy is in Vietnamese and contains no emoji.
- Self-audit:
  - Type: weights and sizes follow the tables; no weight above 700.
  - Color: tint pairs are not mixed; secondary text suits its ground; no red expenses.
  - Composition: reuses the grid and card patterns; no new surface style, border, or shadow beyond the rules of the screen's set.
  - Interaction: hover, focus, disabled, loading, empty, and error states exist; every control does something or is visibly off.
  - Truth: copy claims only what happened (for example, no AI claim when the rules read the text); no invented figures.
  - Responsive and access: 44px targets, keyboard reach, accessible names, text beside color and beside the pace marker.

## Open questions

Each is a layout difference between a former artboard and the product that no ADR decides. The sections above describe the product.

- S02: the highlight of a new row was drawn with 20px corners and is built with `radius-md`.
