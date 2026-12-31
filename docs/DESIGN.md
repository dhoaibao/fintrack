# FinTrack · Design standard

Shared UI design standard for FinTrack, a Vietnamese personal finance app. It speaks Vietnamese by default and English by choice ([ADR-090](decisions/ADR-090-multi-language.md)). Indigo is the one accent, on a light blue-gray ground or, in Dark, a deep indigo one. Cards are quiet white surfaces with a hairline stroke, text carries the hierarchy, and color is kept for meaning.

A [UI redesign](specs/ui-redesign.md) replaced the screens part by part ([ADR-043](decisions/ADR-043-ui-redesign-foundations.md)). This document describes the one set of tokens and components that came out of it ([ADR-057](decisions/ADR-057-one-look.md)). Each device chooses a Light or a Dark theme ([ADR-059](decisions/ADR-059-redesign-theme-choice.md)).

## Source of truth

Design has two sources, both in the repository ([ADR-042](decisions/ADR-042-design-md-source.md)):

- [`packages/ui/src/theme.css`](../packages/ui/src/theme.css) is the only file that holds token values, and it wins for them. The exceptions are the app icon, whose files carry its colors, the Google logo on the Google sign-in button, whose colors are Google's ([ADR-073](decisions/ADR-073-google-logo.md)), and email, which copies the Light values it uses into [`email-theme.ts`](../apps/api/src/notification/email-theme.ts), checked by a test ([ADR-070](decisions/ADR-070-email-templates.md)). Email shows the app icon from `{origin}/icon-192.png` beside the name ([ADR-079](decisions/ADR-079-email-logo-and-header.md)), in the receipt of [ADR-081](decisions/ADR-081-email-receipt-layout.md).
- This document holds everything else: rules, component patterns, screen layouts, and the font sizes and radii outside the token scales.

How to use and change them:

- Take colors from the tokens. If a color has no token, add the token to `theme.css` first. Take font sizes and radii from the tokens, or from the lists below. Do not invent values.
- A design change is made here and in `theme.css`, together with the code. A change that departs from an accepted decision still needs an ADR.
- Until [ADR-042](decisions/ADR-042-design-md-source.md) the design source was a set of canvas artboards, which could not be rendered and have been removed.
- Earlier ADRs, specs, and code comments name artboards such as `S-Tx-Desktop` or `C-Controls`. The redesign replaced the screens they drew, so where they differ from this document, this document wins. The cited text is in the git history at commit `bad175c`.
- Layout detail that this document does not carry is found only in the product code and the git history.

The product UI is in Vietnamese by default, with English as a second language ([ADR-090](decisions/ADR-090-multi-language.md)). Quoted Vietnamese strings in these docs are literal UI copy or sample input; do not reword them in the product. The English copy is in the same dictionaries as the Vietnamese, with the terms of the [multi-language record](specs/multi-language.md#terms). Money and dates read the same in both. Product widths are 1440px for desktop and 390px for mobile.

## Rules for every screen

- **Font:** Inter at 400, 500, 600, and 700. 700 for titles and amounts; 600 for labels, buttons, and card titles; 500 for content. Nothing below 11px.
- **Contrast:** secondary text keeps at least 4.5:1 in both themes.
- **Money amounts:** a true minus sign "−", a dot as the thousands separator, and `tabular-nums`. The ₫ symbol is a separate span, 62% of the number's size, in `text-muted`. Money in has a "+" and takes `success`; expenses keep the normal text color. Do not color expenses red.
- **Dates:** `dd/mm/yyyy`; weeks start on Monday. The default timezone is Asia/Ho_Chi_Minh; the workspace timezone applies ([ADR-002](decisions/ADR-002-money-and-tenancy.md)).
- **Mobile:** touch targets of at least 44px.
- **Color has one job each:** `primary` (indigo) is the only accent, for the main action, links, the selected item, and the main series of a chart. `success` is only for money in and good states. `warning` (orange) is only for warnings, due items, and spending ahead of pace. `danger` is only for deleting and errors.
- **Category and jar colors:** always use a tint pair (background and text of the same name). Do not mix pairs.
- **Fixed colors:** a wallet and a category keep their colors; filtering does not change them.
- **Words with color:** a state is never told by color alone.
- **Budget pace:** always include a line of text ("Còn dư 2,33 tr so với nhịp", meaning 2.33 million under pace, or "Vượt nhịp 106.000 ₫", meaning 106,000 ₫ over pace); never show only the marker.
- **Two themes:** every screen works in Light and Dark. Use token names only, so that a theme changes values and nothing else.
- **Elevation:** a card is `surface` with a 1px `border` and `shadow-card`; in Dark the shadow is gone and the stroke stays. A dialog, sheet, or toast takes `shadow-overlay`. A list, menu, or chart tooltip that floats beside its trigger takes `shadow-popover` ([ADR-044](decisions/ADR-044-redesign-shared-components.md)). In Dark each of these sits on `surface-2` with a `border-strong` stroke.
- **No emoji.** Icons are lucide-react, except the Google logo ([ADR-073](decisions/ADR-073-google-logo.md)).

## Tokens

Values are in [`theme.css`](../packages/ui/src/theme.css). `packages/ui/src/styles.css` maps its variables to utilities.

### Themes

Dark values apply under `[data-theme='dark']`, on any element, and the `dark:` variant keys on the same attribute. No style follows the color scheme of the system by itself. A script in `apps/web/index.html` sets the attribute before the first paint from the choice that the device keeps: Light, Dark, or that of the system. A device that has chosen none is Light ([ADR-059](decisions/ADR-059-redesign-theme-choice.md)).

### Colors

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
| `wallet-indigo`, `wallet-magenta`, `wallet-teal`, `wallet-slate`, `wallet-orange`, `wallet-sky`, `wallet-pink` | Solid fill of a wallet card, tile, dot, and swatch, the same in both themes |
| `on-wallet`, `wallet-text`, `wallet-shade`, `wallet-glow`, `wallet-glow-soft` | Text, ₫, boxes, and circles on a wallet card |
| `on-band`, `band-label`, `band-muted`, `band-action`, `band-fill`, `band-good`, `band-good-soft`, `band-avatar`, `on-band-avatar` | Text, buttons, badge, and avatar on the header band; the first three also on the panel of the auth screens |
| `band-glow`, `band-glow-soft` | The two circles of the panel of the auth screens, the same in both themes |
| `chart-1`, `chart-2`, `chart-3`, `chart-4`, `chart-5`, `chart-6`, `chart-7` | Series colors, the same in both themes. `chart-4`, `chart-6`, and `chart-7` are under 3:1 on white and need a text label |
| `chart-other` | Only "Khác" |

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

These pairs have a Light and a Dark value. Category records name one of the eight (`categoryColorTokenSchema` in `packages/shared`).

## Typography

The font is Inter (`font-sans`), served by the app. Sizes are the same in both themes.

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

`text-small` and `text-caption` carry no weight of their own.

Sizes outside the token scale:

| Size / line (px) | Where |
| --- | --- |
| 13 / 16 | Day and month in a picker |
| 13 / 19 | Count and short help of the recurring rules on a phone, unit at the end of a field, way over the title, line under the title of a form, amount at the end of a floating list row, month in the stepper, link under a filter section, ₫ of a filter amount, label of a switch or a tab, text of an empty region, text of the pace note, of the line and the cards under it, and of a budget setting on a phone, labels, lines, and headings of the goal and debt screens, of quick add, and of the provider screen, text of a notification and of its settings, lines and the resend link of the auth screens |
| 14 / 18 | Hour and minute in a time column |
| 14 / 19 | Row of a floating list, menu, or filter |
| 16 / 23, 700 | Colon between the time columns |
| 12 / 17 | Chart tooltip, count in a filter row, notes of the goal figures, lines of the debt screens, of quick add, and of the provider screen, copyright line of the auth panel |
| 12 / 28 | "Xóa tất cả" beside the applied filters |
| 15 / 21 | Row of a bottom sheet |
| 17 / 24, 700 | Title of a bottom sheet, of the full-screen transaction detail, and of the recurring rules, title of a goal, of a debt, of "Cài đặt", of "Tài khoản", of the AI providers, and of the notification settings on a phone |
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
| 30 / 44, 700, tracking -0.03em | Amount of the transaction detail; what is left of the budget month; total of the debts |
| 20 / 29, 700, tracking -0.02em | Amount spent of a jar, name beside the logo in the auth panel |
| 14 / 20, 700 | Figure of the budget summary on a phone |
| 15 / 18, 700 and 11 / 13, 600 | Day and month in the date tile of a payment |
| 11 / 14, 600, tracking 0.04em, uppercase | Column heads of the latest rows and of the debt table |
| 11 / 14, 600, no tracking | Type badge of a wallet card, month under the asset chart |
| 14 / 20, 700 | Initials in a 36px avatar, title of an unread notification |
| 16 / 23, 500 | Field of the command palette |
| 12 / 17 and 13 / 19, 700 | Initials in a 32px and a 40px avatar |
| 12 / 17 | Line under the title of the palette's "Nhập AI" row |
| 13 / 20 | Text of an empty screen, lines of "Cách hoạt động", description of a budget method |
| 12 / 17, 600 | Next date of a recurring rule, auto line of a goal card |
| 22 and 36 / 44 | ₫ and amount of the money field |
| 16 / 26, 500 | Line of the auth panel |
| 28 / 36, 700, tracking -0.025em | Title of an auth screen from 1024px |
| 36 / 44, 700, tracking -0.03em | Title of the auth panel |
| 28 / 40, 700 | Amount of the fund on a phone, and of one debt |
| 16 / 23, 700 | Title of the offer of a fund, amount saved on a goal card (tracking -0.02em), month and interest of a debt strategy, amount of an item of quick add, initial in a 40px provider tile |
| 12, 15, 17, 23, and 34, 700 | Percent inside a goal ring of 52, 64, 72, 96, and 140px |

Money amounts use `AmountText` (`packages/ui`) at 15, 18, 20, 24, 30, 36, 40, 52, or 56px. Its ₫ is muted, 62% of the number and never under 11px. Amount tracking is -0.02em at 18 to 24, -0.03em at 30, and -0.04em from 36. Short amounts in dense places read "5,2 tr" or "640k".

## Radius, spacing, and elevation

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

Chips, switches, and progress bars are fully round. Outside the scale: 2px on the color square of a chart tooltip and of a debt tile; 12px on the icon box of a dialog, the user block of the sidebar, the "Nhập AI" row of the command palette, the buttons of the phone band, the panel of the budget card, the icon tiles and the auto panel of the goals, the icon tiles and the debt tiles of the debts, the next row of a debt's payment schedule, the head tile, field, and total bar of quick add, the tiles of the provider chain, the icon tiles of the category form, and the quick-add field of an empty month; 20px on the quick add dialog; 3px on the bar of the current sidebar entry, the color square of a wallet, and the parts and color squares of a budget strip; 1px on the mark of an even pace.

- Spacing steps: 4 (icon and text), 6 (badge), 8 (group of buttons), 12 (inside a row), 16 (between cards), 20 (card padding), 24 (between regions), 32 (page margin), 48 (page end).
- Elevation: `shadow-card`, `shadow-overlay`, and `shadow-popover`, as the rules above say; `shadow-segment` raises a chosen segment, `shadow-knob` a switch knob, and `shadow-add` the add button of the phone bar. A wallet card casts `0 12px 24px -16px` of its own fill, and in Dark takes a 1px inner stroke of `wallet-glow` instead.
- Halos of 3px: `shadow-halo-field` on a focused or open field, `shadow-halo-button` on a button with keyboard focus, `shadow-halo-error` on a field in error.

A ring drawn inside a card to mark a state (item confidence, focus) is not elevation.

Motion, on all screens: none on dialogs, sheets, and toasts. Skeleton pulse and button spinner only; the skeleton stops under reduced motion, the toast countdown does not.

## Layout

The shell is F07 ([ADR-047](decisions/ADR-047-redesign-app-shell.md), [ADR-084](decisions/ADR-084-navigation-by-task.md)).

| Width | Shell |
| --- | --- |
| From 1280px | Sidebar of 248px, which folds into the rail; page margin 32px, content up to 1136px on a 12-column grid with 16px gaps. A side column is 352px |
| 768 to 1279px | The sidebar collapses to icons, 72px; page margin 32px |
| Below 768px | Margin 16px, a header band and a bottom navigation bar of four tabs, touch targets of at least 44px |

## Icons and the app icon

Icons are lucide-react with a 2px stroke and round caps; some small action icons take up to 2.6. Sizes: 14px in a badge or key, 16px in a button or input, 17px in a 36px icon box, 18px in the sidebar, 20px in a 44px icon box, 22px in the bottom bar. The one icon that is not lucide is Google's "G" on the Google sign-in button: inline SVG in Google's four colors, 16px, the same in both themes, never recolored ([ADR-073](decisions/ADR-073-google-logo.md)).

The app icon is two stacked wallet cards with a rising balance line that ends in an orange dot, on the indigo of the Light `primary`, with corners rounded at 28% of the side. It keeps its colors in both themes. Do not recolor the cards, add a shadow, stretch it, or place it on a busy image; around the horizontal logo with the name, leave at least half the icon's height free. The sources are in `apps/web/icons`; `bun run --filter @fintrack/e2e icons` renders the exports into `apps/web/public`. The link-preview image is not made yet ([ADR-043](decisions/ADR-043-ui-redesign-foundations.md#app-icon)).

## Component and screen codes

| Code | Name | Former artboard (history) | Build phase |
| --- | --- | --- | --- |
| F01 | Tokens | `C-Tokens` | 1 |
| F02 | Controls: button, input, tab, chip, switch, badge | `C-Controls` | 1 |
| F03 | Finance cards: card, figure, wallet, goal, debt, AI item, suggestion | `C-Cards` | 1 (figures) · 2–3 (the rest) |
| F04 | Lists, tables, filters, pickers | `C-Lists` | 1 |
| F05 | Floating layers, bottom sheet, toast, dialog, notice, empty/error/loading states | `C-Feedback` | 1 |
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
| S10 | Wallets | `S08-Wallets-*`, `M-WalletForm-*` | redesign |
| S11 | Admin app | none | admin portal |

## Component patterns

F01 to F07 describe the shared components and the patterns of the screens. Components live in `packages/ui`, written by hand in the shadcn/ui pattern over Radix behavior ([ADR-006](decisions/ADR-006-design-system-foundation.md), [ADR-007](decisions/ADR-007-overlay-components.md), [ADR-044](decisions/ADR-044-redesign-shared-components.md), [ADR-045](decisions/ADR-045-redesign-pickers.md), [ADR-046](decisions/ADR-046-redesign-remaining-components.md)). The gallery (`bun run build && bun run --filter @fintrack/web gallery`) shows them in both themes.

### F01 Tokens

The values are in `theme.css`; their roles, type, radius, and elevation are in the sections above.

### F02 Controls

#### Buttons

| Variant | Fill and text |
| --- | --- |
| primary (also `dark`) | `primary`, `on-primary` |
| secondary (also `soft`) | `surface` with a `border` stroke, `text` |
| ghost | none, `text-2`; `surface-2` on hover |
| danger | `danger-soft`, `danger` |
| danger-solid | `danger-strong`, `on-danger` |

- Sizes: 34px (side padding 14, `text-small`), 38px default (the same), 44px for the main action on a phone (18, `text-body`). Icon buttons: 32, 38, and 44px, with a 17px icon, or 20px at 44px. All 600, `radius-control`, gap 8.
- Hover: 94% brightness, 108% in Dark. Keyboard focus: `shadow-halo-button`. Disabled is 40% opacity. A loading button is disabled and shows a spinner; an icon button shows the spinner alone.

#### Fields

- 40px, `radius-control`, `surface` with a 1px `border`, side padding 12, `text-body`. The label stands 6px above in `text-small` 600 `text-2`.
- Focus: `primary` stroke with `shadow-halo-field`. Error: `danger` stroke with `shadow-halo-error`, kept on focus, and a `text-caption` `danger` line with a 13px icon that says how to fix it.
- Disabled: `surface-2`, `text-muted`, 60% opacity.

#### Money

- **Money field** (`MoneyInput`): a `surface-2` panel with `radius-notice`, padding 16, gap 8; the label, the sign and a typeable amount of 36px 700, and a 22px ₫ in `text-muted`; 30px quick chips "+10k", "+50k", "+100k", "+500k" on `surface` with a `border` stroke, 44px to touch on a phone; a hint or an error line under them. Money in is `success`, a transfer `text-muted`; an amount that moves no money, such as a target or a limit, is drawn as a transfer, without a sign. Text is read as quick add reads it, Vietnamese or English ([ADR-092](decisions/ADR-092-english-money-in-forms.md)), so "2tr5", "2.5m", and "150,000" are amounts; a bare number counts from 1, so "500" is 500 ₫ ([ADR-094](decisions/ADR-094-amount-fields-from-one.md)); a field may take a typed 0, as the extra amount of the debt plan does. The panel takes `shadow-halo-field` while the amount has focus.
- **Amounts:** `tabular-nums`, the ₫ at 62% of the number and never under 11px, in `text-muted`.

#### Checkboxes and chips

- **Checkbox:** 18px, `radius-kbd`; off, a 1.5px `border-strong` stroke; on, `primary` with a 12px `on-primary` check. Focus: `shadow-halo-button`.
- **Chip:** 30px, round, side padding 12, `text-caption` 600, `surface` with a `border` stroke and `text-2`; pressed, `primary-soft` with a `primary` stroke and text.
- A chip may end with a count: an 18px round badge, 11px 700, `primary` with `on-primary` when pressed, else `surface-2` with `text-muted`. In Dark a pressed chip writes in `primary-hover`.

#### Tabs, segmented control, and switch

- **Tabs:** a round track on `surface` with a `border` stroke, padding and gap 4; tabs 36px (34px on a phone), side padding 14, `text-small` 600 `text-muted`; the open one `primary-soft` with `primary` (Dark: `primary-hover`). A list that does not fit scrolls sideways.
- **Segmented control:** a `surface-2` track with `radius-control`, padding 3, gap 2; segments 28 or 32px with `radius-segment`, `text-caption` 600 `text-muted`; the chosen one `surface`, `text`, `shadow-segment`. In a form the segments share the width.
- **Switch:** a 36 by 20px track, `primary` on and `border-strong` off, with a 16px `knob` and `shadow-knob`; a label in 13px 500 `text-2`, 8px away.

#### Badges

- 18 to 22px high, `radius-badge`, `text-caption` 600, in a color of its meaning on that color's soft ground, or on `surface-2`.

### F03 Finance cards

- **Card:** `surface`, a 1px `border`, `radius-card`, `shadow-card`, padding 20. A screen below may give another padding.
- **Figure card:** a label, the figure, and a badge or a note under it (S01, S03). On S01 from 768px the trend line of F06 stands at the right of the figure, or under it where the card is too narrow, and a comparison is a 20px badge with a 12px arrow, `success-soft` for good news and `surface-2` otherwise, before its words.
- **Wallet card:** a solid fill of the wallet's color with two faint circles, the initial in a 26px box, the name, a type badge, the balance, and under it "•••• {last4}" in 11px at 0.14em for a wallet with digits, with "{change} tháng này" in `on-wallet` at the end of that line (S01, [ADR-065](decisions/ADR-065-redesign-wallets.md), [ADR-069](decisions/ADR-069-redesign-overview-changes.md)). A wallet with no color of its own takes that of its type: bank `wallet-indigo`, e-wallet `wallet-magenta`, cash `wallet-teal`, credit `wallet-slate`, savings `wallet-sky`.
- **Goal card and debt tile:** S05 and S06.
- **AI item card:** S02. Its confidence badge reads "Chắc chắn N%" (`success-soft`), "Khá chắc N%" (`warning-soft`), or "Cần bạn xác nhận" (`danger-soft`).
- **Suggestion:** a card on `warning-soft` with its words and an action (S01, S05).

### F04 Lists, tables, filters, and pickers

- The list is the main form, on phones and narrow columns. A table is only for wide screens where columns are compared.
- **Day line:** a bar over the rows of a day with the day and its figures.
- **Row:** a 36px tint icon box, the title over its second line, and the amount at the end. A transfer amount is muted and unsigned. The chosen row and a newly saved one are `primary-soft`.
- Multi-select and swipe actions are not built.

#### Filters

- The trigger is a 34px secondary button "Lọc" with a 16px icon; with filters it reads "Lọc · 3" and takes a `primary` stroke.
- A 290px layer, padding 6: sections with a `text-overline` uppercase heading, apart by a line. A row is at least 36px: a checkbox, an optional 24px leading shape, the name, and a count in `text-caption`. Choices without an order are chips. An amount has two fields, "Từ" and "Tối đa", each with ₫ in `text-muted`. Under a line: "Xóa lọc" and the apply button, whose words the caller gives.
- Applied filters are 28px round chips on `primary-soft` in `primary` `text-caption` 600, each with a 13px remove button, and "Xóa tất cả" in `text-muted`.

#### Pickers

Values are `YYYY-MM-DD`, `YYYY-MM`, and `HH:mm`; the caller gives today and now in the workspace time zone. Each floats from 768px and is a bottom sheet below, with its actions at the bottom and touch areas of at least 44px ([ADR-045](decisions/ADR-045-redesign-pickers.md#touch-areas-on-a-phone)).

- **Date:** a field reading `dd/mm/yyyy` with a 16px calendar icon, or a picker chip; a 280px layer, padding 10. The head has 30px arrows and "Tháng 12, 2026" in `text-body` 700. Weeks start on Monday under 28px `text-overline` names without tracking; days are 34px circles, rows 2px apart. The picked day is `primary`; today has a 1.5px `primary` ring; days of other months are `text-muted`. A debt due is a 4px `warning` dot under the day, a recurring run a `text-muted` one, with a legend. Under a line: the chips "Hôm nay" and "Hôm qua".
- **Picker chip:** where a field would take too much room, as on an item card, a date or a select opens from a chip instead ([ADR-071](decisions/ADR-071-quick-add-chip-pickers.md)): at least 30px, `radius-icon-sm`, side padding 10, `text-caption` 600, `surface-2` with a `border` stroke (`primary` and the field halo while open); a 14px icon, the value or the placeholder, which wraps, and a 13px chevron; `warning-soft` while nothing is chosen. It reaches 44px to touch on a phone. Its label is heard and not seen, and what it opens is the same as from a field.
- **Date range:** the field reads "01/12 – 16/12/2026". Chips "Tháng này", "Tháng trước", "7 ngày", "30 ngày"; both ends `primary`, the days between on `primary-soft`; under a line, "Xóa" and "Áp dụng". Nothing changes before "Áp dụng".
- **Month:** a 38px stepper with `radius-control`: 30px arrows around "Tháng 12/2026" and a 15px chevron. Its 280px layer has the year between two arrows and a 4 by 3 grid of 40px months with `radius-icon`, the chosen one `primary`; under a line, the caller's note and "Tháng này". A month outside the limits is at 40% opacity.
- **Time:** a field that takes "1230", "12h30", "12:30", "930", or "9h", with a clock button; a 200px layer, padding 8, with a column of hours and one of minutes in steps of five, 34px rows with `radius-icon-sm`, the chosen one `primary`, rows two or more away in `text-muted`; under a line, "Bây giờ" and "Xong".

### F05 Feedback and states

#### Floating layers and bottom sheets

- From 768px, what a field opens floats 8px under it: `surface` with a `border` stroke (Dark: `surface-2`, `border-strong`), `radius-notice`, `shadow-popover`, padding 6. It keeps 8px from the edge of the window.
- Below 768px it is a bottom sheet on `backdrop`: `radius-sheet` top corners, padding 10 above, 16 at the sides, and 24 below, gap 12, a 36 by 4px handle, the title with a 36px close button, and the main action at the bottom. Its top stays at least 64px down.
- A sheet may draw a head in place of its title: an icon, the title (18px) over a line, and a 32px close button; and it may stand on `bg`, as quick add does. That line describes the dialog.
- **Select:** opened by a field or a picker chip; rows 40px (48px with a second line, 56px in a sheet), `radius-control`; the pointed row is `surface-2` (Dark: `surface-3`); the chosen one has a `primary` check, or in a sheet a filled radio circle. Groups have a `text-overline` heading. A disabled row is at 55% opacity. A searchable list has a search field that stays at its top; on a phone the list, not that field, takes the focus. A list may end in an action row, under a line from 768px: a 28px `surface-2` box with a `primary` plus before its words. It is reached by the arrow keys and is never the value.
- **Combobox:** a field that takes any text, with suggestions under it on every width (52px rows, the typed part bold) and a last row `Dùng “…”` with "Tên mới".
- **Menu:** at least 230px, rows 36px with a 16px icon and, at the end, a key hint 22px high; a destructive action is `danger`, apart under a line. In a sheet: 52px rows with 18px icons and no key hints. Over its rows it may have a header about its subject, and among them one setting, a label with a control that leaves it open; with a header it is 280px. It lines up with the end of its trigger, or its start, and keeps 8px from the edge of the window. From 768px a menu with a setting is a modal dialog of buttons with the same look, moved by Tab, since a menu may not hold a control ([ADR-059](decisions/ADR-059-redesign-theme-choice.md)).
- **Tooltip:** a line about a control is `text` ground with `bg` text, `text-caption` 600, `radius-icon-sm`, with an arrow. The values of a chart point stand on the floating surface, at least 190px: a title, a row for each series with its 8px color square, and an optional note under a line. A touch opens neither form.

#### Toasts

- 420px from the `sm` breakpoint, 16px side margins below it: `surface` (Dark: `surface-2`, `border-strong`), a 1px `border`, `radius-notice`, `shadow-overlay`; a 28px icon box tinted 14% with `success`, `danger`, or, for AI, `primary`; title `text-small` 600 over a `text-caption` `text-muted` line; a 30px action on `surface-2` (Dark: `surface-3`), 44px to touch below `lg`; with "Hoàn tác", a 2px `primary` countdown. A compact toast is a 40px pill with a check.
- Closes after 4 s, or 8 s with "Hoàn tác"; paused by hover or focus. An error does not close itself and always has an action. At most 3, newest at the bottom; a swipe right dismisses.
- Below `lg`, only an error has a close button, of 44px.
- Place: bottom center, 24px up from `sm`, 104px up below it (above the bottom bar). While a modal dialog or sheet is open, at the top: 16px down below `sm`, else 24px ([ADR-027](decisions/ADR-027-toast-placement-and-key-hints.md)).

#### Dialogs and empty states

- **Dialog:** 420px, 24px from the sides of a phone, on `backdrop`; `surface` (Dark: `surface-2`, `border-strong`), `radius-card`, `shadow-overlay`, padding 24, gap 16. A 44px icon box on `danger-soft`, or `surface-2` (Dark: `surface-3`); title 18px 700; text 14px `text-2`, 6px under it; 38px buttons at the right, the way out first. A form has a 32px close button and a line over its actions. A confirm dialog has the `alertdialog` role, ignores outside clicks, and opens focused on cancel.
- **Empty state** (`EmptyState`): a card, centered, gap 10, with its icon box on `primary-soft`, on `surface-2` for no results, or on `danger-soft` for an error. Of a region: a 48px icon box with `radius-notice`, title 15px, text up to 260px in `text-muted`, a 34px button. Of a screen: 52px with `radius-card`, title 16px, text up to 360px, a 38px button. An error code such as "Mã lỗi FT-503" may stand under the button.

#### Notices and loading

- **Notice:** stays in the page on `primary-soft`, `success-soft`, `warning-soft`, or `danger-soft`; each screen below gives its words and actions.
- **Loading:** skeleton shapes on `surface-3` in the form of the content, with an accessible label: lines with `radius-badge`, blocks with `radius-icon`, circles. Each data region loads and fails by itself, with "Thử lại". Error format: [ADR-008](decisions/ADR-008-api-error-contract.md).

### F06 Charts

- Series colors run in fixed order from `chart-1` to `chart-7`; `chart-other` is only "Khác" ([ADR-039](decisions/ADR-039-overview.md)). A category keeps its color.
- **Cash flow** (S01, [ADR-068](decisions/ADR-068-redesign-overview-cash-flow.md)): a pair of bars for each month, "Thu" in `primary` and "Chi" in `warning`, 16px wide, 4px apart, with 4px tops, in a 140px plot on a `border` baseline, with no grid and no vertical axis. Past months stand at 55%, the current one full on a `surface-2` panel of `radius-icon-sm`; "T{n}" under each in `text-overline` without tracking, `text-muted`, the current one `text` 600. Over the bars, in `text-caption` over `text-body` 700: "Thu {n} tháng" and "Chi {n} tháng" with 10px keys of a 3px radius, "Tỉ lệ tiết kiệm" in `success`, or `warning` below 0, and at the end "Tháng {m} · đến {dd/MM}" over the month's short amounts. A pointed month floats its name, "Thu", and "Chi". The range is a segmented control "3T", "6T", and "1N", "6T" first.
- **Trend line** (S01, [ADR-069](decisions/ADR-069-redesign-overview-changes.md)): 76 by 30px, up to six points evenly apart, from the lowest to the highest with 4px above and below, or through the middle when equal; a 1.75px line over its area at 10%, ending in a 2.75px dot filled `surface`. "Thu" in `success`, the other cards in `primary`. It is hidden from a screen reader, which hears the figure and the comparison.
- **Debt projection** (S06): a 3px `primary` line over its area at 12%; from 768px a 10px dot at its end and months under it in `text-caption` `text-muted`.
- **Ring** (S05): a `surface-3` track, an arc with round caps in the ink of the goal's tint, and the percent in 700 in the middle.
- **Progress bar:** fully round on `surface-3`; the sizes and colors are in S04, S05, and S06. A card's debt bar takes the ink of its look, since used credit is no good state.
- **Parts of a whole:** a segmented bar, not a donut. Spending by category is a 10px bar, parts 2px apart in the ink of each category's tint, up to six and then "Khác" in `text-muted`. The strips of a budget method take the chart colors in the order `chart-1`, `chart-7`, `chart-3`, `chart-4`, `chart-2`, `chart-5`, `chart-6`.

### F07 App shell and command palette

[ADR-047](decisions/ADR-047-redesign-app-shell.md); the navigation by task is [ADR-084](decisions/ADR-084-navigation-by-task.md). The widths are those of "Layout". Each screen has one place in the navigation, and exactly one entry or tab is current on it.

**Sidebar (from 1280px).** 248px, `surface` with a `border` stroke at its end, the height of the window, padding 18 above, 12 at the sides, 16 below. The app icon at 32px, "FinTrack", and a 28px button that folds the sidebar. The workspace: a `surface-2` box with a stroke and `radius-icon`, `surface-3` under the pointer, a 24px `primary-soft-strong` tile with its initial, "Không gian" over its name, and a 16px `ChevronsUpDown` in `text-muted`. It opens the menu "Chọn không gian": the workspaces, the current one with `Check` and "(đang dùng)" for a screen reader, then over a line `Plus` "Tạo không gian mới", which reads "Đã có tối đa 5 không gian" and is off at 5 owned. The account menu and the page "Tài khoản" list the same items. "Tạo không gian mới" is a form overlay with the field "Tên không gian" (placeholder "Ví dụ: Gia đình"), "Hủy", and "Tạo không gian" ([ADR-082](decisions/ADR-082-redesign-workspaces.md)). Under it, outside the landmark "Điều hướng", one row: a 36px button in the look of a search field ("Tìm kiếm", a 16px `Search`, the key "⌘K" or "Ctrl K" by device) that fills the row and opens the palette, and the 36px bell. Then the landmark: Tổng quan (`LayoutGrid`), Giao dịch (`ArrowLeftRight`), Ví (`Wallet`, while the wallets are open) without a heading; "Kế hoạch" under a `text-overline` heading with Ngân sách (`PieChart`), Mục tiêu (`Target`), Nợ (`CreditCard`); space; and at the foot, over a line, Cài đặt (`Settings`). Entries 38px, `radius-control`, 18px icon, `text-2`; the current one `primary-soft` with `primary` 600 and a 3px bar at the edge of the window. The rules mark Giao dịch, a goal or a debt its list, `/wallets` Ví, and `/settings` with its pages Cài đặt; `/account` marks none. Under the landmark the user block: a 32px avatar, name, email, and a chevron.

**Rail (768 to 1279px, or folded).** 72px: the icon, a button that opens the sidebar where there is room, search and the bell, a line, Tổng quan, Giao dịch, Ví, a line, Ngân sách, Mục tiêu, Nợ, space, Cài đặt, and the avatar at the foot. Each is a 44 by 40px icon of 19px in `text-2`, `radius-control`, `surface-2` under the pointer, with its name as its label and title; the bell's name holds the unread count, and search has no key.

**Account menu.** A header with a 36px avatar, name, and email; the workspaces; "Cài đặt" (`Settings`), which opens `/settings`; the setting "Giao diện" with "Sáng", "Tối", and "Hệ thống"; "Đăng xuất" under a line. The wallets are not in it: Ví of the side and of "Tài khoản" lead to S10. With the theme row it is a dialog of buttons, a bottom sheet on a phone ([ADR-059](decisions/ADR-059-redesign-theme-choice.md)).

**Search and the bell.** From 768px they belong to the side, on every screen, and no screen header holds them; the field "Tìm kiếm" in the list card of S03 stays and opens the palette too. Below 768px each main screen holds a 44px search and bell in its header or band ([ADR-048](decisions/ADR-048-redesign-overview.md) to [ADR-055](decisions/ADR-055-redesign-notifications.md)). The bell is a stroked square (36px in the sidebar, 44px on a phone) or a rail icon, with a 7px `warning` dot while anything is unread.

**The list behind the bell** ([ADR-055](decisions/ADR-055-redesign-notifications.md); rules in [ADR-038](decisions/ADR-038-notifications.md)). From 768px a 520px dialog with "Cảnh báo ngân sách và nhắc hạn trả nợ" under "Thông báo"; below, a bottom sheet. Chips "Tất cả" and "Chưa đọc" with counts ("Chưa đọc" off at 0). Rows over lines: a 36px tile (a card for a debt, a pie for a jar), `warning-soft` while unread and `surface-2` once read; title 14px, 700 unread and 600 read; text 13px; time 12px, "Hôm nay · HH:mm" today; an 8px `primary` dot while unread. At the end "Cài đặt thông báo": a ghost button over a line from 768px, a full-width button below. Empty: a 52px `primary-soft` bell tile, "Không có thông báo", and its line; loading: row placeholders; a failed read says so with "Thử lại". An open list keeps the look of the overlay it opened in when the window crosses 768px.

**Phone bar (below 768px).** `surface` with a line above, padding 8 and 28 below: "Tổng quan", "Giao dịch", a 56px `primary` add button in a 4px ring of the ground with `radius-fab` and `shadow-add`, raised 30px, "Kế hoạch" (`ClipboardList`), "Tài khoản" (`CircleUser`). Tabs have a 22px icon over an 11px name; the current one `primary`, the others `text-muted`. Giao dịch is current on the transactions and their rules; Kế hoạch on the budget, the goals, and the debts, and it opens the plan screen last opened in the session, else the budget; Tài khoản on `/account`, the wallets, and the settings. A tap on add opens the transaction form, a hold quick add. Sub-pages (`/settings` and its pages, one goal, one debt, S10) have neither the bar nor the row, but their own header.

**Plan switch and transaction tabs.** Links between sibling screens in a `surface` pill with a stroke, padding 4: 34px links (44px to touch), `text-small` 600, the current one `primary-soft` and `primary`, the others `text-muted`. "Kế hoạch" (Ngân sách, Mục tiêu, Nợ) stands under the phone header of the three plan screens, and not from 768px. "Giao dịch" (Giao dịch, Định kỳ) stands under the header of S03 and of the rules at every width.

**Command palette.** Opens with ⌘K, Ctrl+K (from 768px), or a search button. "Màn hình" lists Tổng quan, Giao dịch, Định kỳ, Ví (while the wallets are open), Ngân sách, Mục tiêu, Nợ, Cài đặt, Nhà cung cấp AI, and Cài đặt thông báo. A 600px panel near the top, `radius-card`. A 52px head with a `primary` search icon, the field "Tìm màn hình hoặc gõ khoản chi", and an "Esc" key, on a phone a close button. Text with a digit shows first a `primary-soft` row with a faint `primary` stroke: a 32px `primary` icon box with `Sparkle`, "Nhập AI" over "AI đọc câu này, bạn kiểm tra rồi mới lưu", and a key "↵ Phân tích"; chosen, it has a halo ([ADR-096](decisions/ADR-096-quick-add-model-only.md)). "Màn hình" and "Thao tác" rows are 44px with a 28px icon box and a 15px icon; the chosen one is `primary-soft` with a chevron. From 768px a line of keys closes it. "G" then "T" opens transactions.

## Screens

S01 to S10 describe the screens.

### S01 Overview

Rules: [ADR-048](decisions/ADR-048-redesign-overview.md). Each block loads and fails by itself ([ADR-039](decisions/ADR-039-overview.md)), saying "Đang tải…", or "Không tải được khối này" with "Thử lại", under its title. Blocks are cards with a 15px title and a line under it.

**The getting-started card** ([ADR-083](decisions/ADR-083-redesign-getting-started.md)): "Bắt đầu với FinTrack" over "Đã xong {n}/3 bước cần thiết", shown only once its reads have landed and until a wallet, a transaction, and a budget plan exist; no placeholder, no error, no dismiss, and no switch in "Tùy chỉnh". Four rows, two to a row from 1024px, each at least 56px, `radius-control` with a `border` stroke: a 36px `radius-icon` box, `success-soft` with a `success` check when done or `primary-soft` with the step's icon in `primary`; the title in `text-body` 600 over its line in `text-caption` `text-muted`; a chevron, or "Đã xong" in `success`. "Tạo ví", "Ghi giao dịch đầu tiên", "Chọn phương pháp ngân sách", and "Kết nối AI" with a `surface-2` badge "Không bắt buộc".

**From 768px**
- Header: the date over the greeting (`text-h1`); the current month, "Tùy chỉnh", "Nhập AI", primary "Thêm giao dịch". Search and the bell are the side's.
- The getting-started card, full width, when it shows.
- "Tổng tài sản · N ví" (the counted wallets), the total (`text-display`), and its change: a pill with an arrow and the percent, then "+X ₫ so với dd/MM" in `text-caption` `text-muted` ([ADR-069](decisions/ADR-069-redesign-overview-changes.md)); at the end of that row "Quản lý ví", a `primary` link with a chevron, a line, and a 34px secondary "Thêm ví" ([ADR-065](decisions/ADR-065-redesign-wallets.md)). A card for each wallet, 148px, two to a row or four from 1280px, with placeholders of the same size while they load: the wallet card of F03.
- Four figure cards, two to a row or four from 1280px: label and a 28px icon box, the figure (`text-amount`) with its trend line, and under them: for "Thu" and "Chi" the comparison "so với T{m}", or the sources and the share of income where nothing compares; for "Ngân sách còn lại" the pace; for "Nợ còn lại" the comparison and the count. "Thu", "Chi", "Ngân sách còn lại", "Nợ còn lại". When the overview cannot be read, "Thu" and "Chi" keep their labels and show its error with "Thử lại", and the other two keep showing from their own reads.
- Loading placeholders stand in the loaded order at both widths, also while the workspace is read.
- Main column: "Dòng tiền" over "Thu và chi {n} tháng gần nhất", the cash-flow chart of F06 with "3T", "6T", or "1N", or "Chưa có khoản thu hay chi nào." when the shown months hold neither; "Giao dịch gần đây" with "Xem tất cả", the chips "Tất cả", "Chi", "Thu", "Chuyển ví", column heads, and up to six rows under a gray bar for each day; "Mục tiêu & quỹ", up to three rows with a 30px icon box, a status badge, amounts, and a 6px bar.
- Side column, 352px from 1280px and under the main one below: one suggestion on `warning-soft`; "Sắp đến hạn" with a date tile for each payment and their total; the budget card (what is spent on a gray panel, with "Thu nhập tạm tính theo tháng N" while the income is provisional, a row for each jar with a bar, the even-pace mark, and the pace in words, and the legend of the mark), or the offer of a plan; "Chi theo danh mục" with a 10px bar of parts, a row for each in its category's tint, and, when a category rose since the same days of last month, a `surface-2` remark of `radius-icon` with a 14px `warning` arrow up and "{name} tăng {p}% so với cùng kỳ T{m}" in `text-caption` `text-2`, the name 600 ([ADR-068](decisions/ADR-068-redesign-overview-cash-flow.md#the-remark)).

**Below 768px**
- The band on `band` with 28px lower corners: the avatar (account menu), greeting over name, 44px search and bell; the total and its change, on `band-good-soft` or `band-fill` (placeholders on `band-fill` while they load); "Nhập AI", "Chuyển ví", "Định kỳ" on 52px tiles.
- Wallet cards of 248 by 136px, swiped, with dots, overlapping the band by 44px.
- The getting-started card, when it shows.
- "Tháng này" with the month, the two month cards; the suggestion; the budget card ("Cả 6 lọ"); today's rows; "Xem thêm" rows for categories (with the bar, and the remark when opened), goals, and upcoming that open in place; "Chọn mục hiện trên Tổng quan". A phone draws no chart and no trend line. The line under a transaction and the line under the title of a "Xem thêm" row wrap to two lines at most, never ending in an ellipsis before that.

"Tùy chỉnh" is a 460px dialog from 768px, with "Khôi phục mặc định" and "Xong", and a bottom sheet below. It switches six blocks: budget, transactions, suggestion, categories, goals, upcoming. With nothing in the side column, the main one takes the width.

### S02 AI quick add

Opened by "Nhập AI", the palette, or a long press on Add. Rules: [ADR-054](decisions/ADR-054-redesign-ai.md), [ADR-017](decisions/ADR-017-quick-add-screen-deviations.md), [ADR-023](decisions/ADR-023-quick-add-ai-states.md), [ADR-031](decisions/ADR-031-pending-items.md), [ADR-027](decisions/ADR-027-toast-placement-and-key-hints.md), [ADR-021](decisions/ADR-021-ai-parse-chain.md), [ADR-096](decisions/ADR-096-quick-add-model-only.md).

**Head.** A 40px `primary` tile (12px), "Nhập nhanh bằng AI" (18px), under it a 7px `text-muted` dot and the chain in words ("{first}", or "{first} · dự phòng: {next}"; the description, with no dot, while the list is unread or no profile is on), and close.

**From 768px:** a 760px dialog on `bg`, 20px corners, padding 20, gap 16.
- Sentence field: `surface`, 12px corners, stroke, `primary` stroke and halo on focus, at least 120px, text 16px 600; the off badges "Giọng nói · sắp có" and "Quét hóa đơn · sắp có"; the hint button "{⌘|Ctrl} ↵ để phân tích" with the keys in caps.
- Before a result: "Gõ thử" sample pills, the no-provider card, "Phân tích".
- Result: "N khoản đã nhận ra", a `surface-2` badge with who read it and the seconds, "Phân tích lại"; item cards two in a row; the checkbox "Ghi nhớ cách tôi sửa để lần sau đoán đúng hơn"; a bar (12px) with "Tổng chi", "+N khoản chờ chọn", "Hủy", "Lưu N khoản đã chắc" (secondary, only when some wait), and "Lưu N giao dịch".

**Below 768px:** a bottom sheet on `bg` with the head.
- Input view: field, samples (44px), "Phân tích" at the bottom.
- Result view: back, count, who read it; items with those needing confirmation first; the checkbox; at the bottom "Lưu N khoản" and "Lưu cả N", or one "Lưu N giao dịch · −{chi}".
- After saving: new rows are tinted, with an 8 s undo toast.

**Item card.** `surface`, stroke, `radius-card`, padding 14: a 36px tint tile, title, "từ “…”", the amount (16px, press to type), a 30px remove button (44px on a phone), except on the only item. Picker chips (F04, "Pickers") for category, wallet, and date: the category list under "Chi" and "Thu" with icon boxes, ending in "Tạo danh mục mới"; the wallets with a color square and balance; the date reading "Hôm nay", "Hôm qua", or `dd/mm/yyyy`. The confidence badge ends the row. Under a line: for a split, "Chia N người · tổng …" and "Phần của bạn được ghi là khoản chi"; a question with its answers as chips (44px on a phone) and the helper line. The cards of "Cần xác nhận" on S03 are the same, with "Lưu giao dịch".

**States:** parsing shows a card with "Đang phân tích…", the provider, a 4px progress bar and two skeleton rows, with the field still editable and one parse at a time. When no provider gives a result, the error on `danger-soft` says to retry, to add or check an API key, or to enter the transaction by hand; the sentence stays ([ADR-096](decisions/ADR-096-quick-add-model-only.md)). No provider: a card "Chưa kết nối AI" with "Thêm nhà cung cấp AI". A failed read or parse is said on `danger-soft` with "Thử lại". An edited sentence: "Câu đã sửa. Kết quả bên dưới là của câu trước." A save without an answer locks the items and allows only the same save again.

### S03 Transactions

Rules: [ADR-049](decisions/ADR-049-redesign-transactions.md).

**From 768px**
- Header: "Giao dịch" (`text-h1`) over "{month} · N giao dịch trên N ví"; the month picker, primary "Thêm giao dịch". Under it the tabs "Giao dịch" and "Định kỳ" of F07.
- Three cards, padding 18: "Thu", "Chi", "Chênh lệch"; label, the figure (`text-amount`), a count or "Chưa tính N lượt chuyển ví".
- "Cần xác nhận" when items wait: heading, a `warning-soft` count badge, a line, and the S02 item cards in two columns ([ADR-031](decisions/ADR-031-pending-items.md)).
- A card: the chips "Tất cả", "Chi", "Thu", "Chuyển ví" with counts, the 180px search field, "Lọc", the applied filters, then the table. Columns: flexible, 116, 48, 110px; heads in uppercase; a gray bar for each day with its count and net; rows of at least 58px with a 36px icon box, title and "AI" or "Định kỳ" badge over category and note, the wallet after a square in its type's color, time, amount. The chosen row is `primary-soft`.
- Each row ends in a 28px ⋯ "Thao tác", 44px to touch, over the row and beside its button: "Sửa", "Nhân bản", "Tạo lịch định kỳ" (the owner, not for a transfer), and under a line a danger "Xóa giao dịch", without key hints ([ADR-062](decisions/ADR-062-redesign-tx-menu-categories.md)).
- A balance adjustment is a row titled "Điều chỉnh số dư" with the scale icon on the tint of a transfer, "Điều chỉnh tăng" or "Điều chỉnh giảm" in the place of the category, and the amount signed + or − in the text color. Its menu holds "Xóa giao dịch" alone; its detail has "Xóa" with no "Sửa" and no ⋯, "Loại" in the place of "Danh mục", and the badge "Điều chỉnh". Only the chip "Tất cả" counts it ([ADR-067](decisions/ADR-067-redesign-balance-adjustment.md)).
- From 1024px a chosen row opens a 340px card beside the table: "Chi tiết giao dịch", ⋯ "Thao tác khác" ("Nhân bản", "Tạo lịch định kỳ"), close, a 56px icon box, title, a 30px amount, badges for source and kind, rows "Danh mục", "Ví", "Thời gian", "Chia tiền", "Ghi chú", then "Sửa" and a soft danger "Xóa".

**Below 768px**
- The month over "Giao dịch" (24px), 44px search and bell; the tabs; the month picker.
- The cards "Thu" and "Chi" (18px figures); "Cần xác nhận" in one column; the chips with "Lọc"; one card of rows under day lines: title over category and wallet, amount over time.
- Below 1024px, holding "Thêm giao dịch" in the header opens quick add.
- Below 1024px the detail covers the screen: 44px "Quay lại", then "Chi tiết giao dịch", edit, and the 44px ⋯ "Thao tác khác"; the same block on a card; 44px "Sửa" and "Xóa giao dịch". A phone row has no ⋯.

**Form.** A 520px dialog from 768px, a bottom sheet below: the kind as a segmented control, the money field in a stroked panel, "Tên giao dịch", "Danh mục" and "Ví" (or "Từ ví" and "Đến ví") as selects with an icon or a color square and each wallet's balance, "Ngày" and "Giờ" as pickers, "Ghi chú", "Hủy" before the save button. "Nhân bản" opens it filled, dated now, without a split. "Tạo lịch định kỳ" opens the rule form filled, starting tomorrow ([ADR-064](decisions/ADR-064-rule-from-transaction-starts-tomorrow.md)).

**Category form.** "Danh mục" here, in the rule form, and on an item card ([ADR-071](decisions/ADR-071-quick-add-chip-pickers.md)) ends in "Tạo danh mục mới", which opens a 520px dialog or a bottom sheet over what asked: "Tên danh mục"; "Biểu tượng", 44px tiles with a 12px radius, the chosen one in the chosen tint; "Màu", 32px swatches in `radius-icon`; a 2px `primary` ring on each choice; "Hủy" before "Tạo danh mục". A name that is taken is said under its field ([ADR-062](decisions/ADR-062-redesign-tx-menu-categories.md)).

**States.** Placeholders of the cards, then of the list card, whose search field already stands. A failed read replaces the cards and the list with "Không tải được giao dịch" and "Thử lại". A kind or a filter that leaves nothing says "Không có giao dịch thuộc nhóm này" with "Xem tất cả". An empty month: see S08.

Selecting several rows is drawn and not built.

**Recurring rules** (`/transactions/recurring`; rules in [ADR-050](decisions/ADR-050-redesign-recurring.md) and [ADR-035](decisions/ADR-035-recurring-rules-screen.md)).
- From 768px: the way "Giao dịch" › "Giao dịch định kỳ", title and line; primary "Thêm lịch định kỳ"; under it the tabs with "Định kỳ" current. A card with "N lịch định kỳ", the chips "Tất cả", "Đang chạy", "Tạm dừng" (with its count), and rows: 36px icon box, name over schedule, category, and wallet (a rule without a title is named by its category, so its line leaves the category out), why it is paused on `warning`, the amount over "Lần tới dd/mm/yyyy" or a 20px badge. "Cách hoạt động" is a 340px card beside it from 1024px and under it below.
- Below 768px, a tab of "Giao dịch" with the phone bar: title (17px) and primary add, without back, search, or bell; the tabs; the count, the chips, one card of rows, and "Cách hoạt động" as a `primary-soft` callout with a faint `primary` stroke, `radius-notice`, and a 30px icon box.
- Form: a 520px dialog or a bottom sheet: kind, money field, name, "Danh mục" and "Ví", "Lặp lại" and "Sau mỗi" with its unit, "Ngày trong tháng" and "Bắt đầu từ", "Kết thúc" with "Ngày kết thúc", "Ghi chú"; in an edit a row "Tạm dừng" or "Tiếp tục" and a soft danger "Xóa lịch"; "Hủy" before the save button. Removal asks in the alert dialog.
- States: placeholders of the count, chips, and rows; a failed read replaces the list with its words and "Thử lại"; an empty list uses the empty state; a member reads a note and rows that do not open.

### S04 Budget

Rules: [ADR-105](decisions/ADR-105-budget-calendar-month.md), [ADR-051](decisions/ADR-051-redesign-budget.md), [ADR-032](decisions/ADR-032-budget-slice-1.md). The budget counts one calendar month and is always live: nothing here opens, closes, or asks for a day.

**From 768px**
- Header: "Ngân sách" (`text-h1`) over "Tháng N · {method}"; the month picker of S03 ("Chọn tháng"), up to the current month; the method switch "6 chiếc lọ", "50/30/20", "Phong bì", "Zero-based" in the look of a segmented control with 28px buttons, one Tab stop each; below 1024px "Thêm giao dịch", whose hold opens quick add. Search and the bell are the side's.
- Summary card: "Còn lại tháng này" (30px) with "… ₫/ngày · còn N ngày"; "Thu nhập", "Đã chi", "Đã để dành" for 50/30/20 and the six jars, and for zero-based "Chưa phân bổ", or "Phân bổ vượt" when the limits pass the income (18px). What is left is income less spent less set aside ([ADR-095](decisions/ADR-095-savings-jar-counts-transfers.md)). "Nhịp N% · ngày N/N"; for ratio methods a 10px strip of parts, 3px apart, over a wrapping line of color square, name, share, and limit.
- While unassigned categories have spending, a line under the summary on `warning-soft`, `radius-notice`: "N danh mục chưa xếp đã chi {amount}" with a chevron. It is a button that leads to the category card.
- Pace note on `primary-soft` with a faint `primary` stroke, `radius-notice`: a 30px icon box, "Nhịp là gì?", and today's share of the month. A failed write of the page stands under it on `danger-soft`.
- Jar cards, three in a row from 1024px and two below, padding 18: a 32px tile with the jar's icon, name, a 20px badge ("Trong nhịp", "Nhanh hơn nhịp", "Vượt kế hoạch", "Để dành"); the amount spent (20px) beside "/ limit"; a 6px bar with a 2px pace mark; the pace line and "… ₫/ngày". The tile, bar, and line follow the state. A jar to set aside is `success`, has no mark, and reads "Lọ để dành · đã đủ" or "chưa đủ". The savings jar of 50/30/20 and of the six jars counts what the month moved into savings beside what it spent ([ADR-095](decisions/ADR-095-savings-jar-counts-transfers.md)). A jar that takes a share of no income is neutral, with the badge "Chưa có hạn mức" and the line "Chưa có thu nhập để chia", and no limit, mark, or state.
- Envelopes are rows inside their jar: name, "spent / limit", bar, pace line, "Bù từ Khác" when a cover is possible, and "Sửa hạn mức", which opens the field in place. A jar with a hand-set limit has "Sửa hạn mức" under a line.
- A cover asks in the alert dialog "Bù … ₫ cho … từ …?" with "Huỷ" and "Xác nhận bù".
- The income card and the category card, side by side from 1024px.
- **Income card**, "Thu nhập tháng N": the ticked total (20px), with a 22px `warning-soft` badge "Tạm tính theo tháng N" while the month before stands in; one line of help; then a row of at least 48px for each income, the newest first: the checkbox, title (its category when it has none) over the day, and the amount. The whole row is the target, an unticked one is `text-muted`, and a tick saves at once. A failure is said in the card and the tick goes back. A member sees the boxes off and "Chỉ chủ sở hữu chọn được khoản thu để chia." A month without income says so and offers "Thêm giao dịch".
- **Category card**, "Xếp danh mục", the only place that assigns an expense category: one line of help; the unassigned ones first in a `warning-soft` panel, `radius-icon`, headed "Chưa xếp" with "N danh mục · đã chi {amount}"; then the others. Each is a select named by its category, two to a row from 768px, that offers "Chưa xếp", each jar, and "— {envelope}"; it saves as it changes, and keeps the focus. A member sees the selects off.
- "Cài đặt ngân sách": rows of at least 48px with a 30px icon box and a chevron: "Thêm hạn mức", "Tỉ lệ 6 lọ" for the six jars, and the link "Báo khi lọ dùng quá 85%" to the notification settings. The first two open a 520px dialog: name, money field, "Thuộc lọ", and the checkbox "Khác"; the six shares with "%". A setting closes when its write goes through and keeps a failure inside.

**An earlier month.** The summary reads "Còn lại của tháng N" with no figure for a day and no "Nhịp"; in the place of the pace note the same callout says "Tháng đã qua" and that the figures are recomputed with the method, limits, and categories of today. Jars have no mark, no figure for a day, and only "Trong kế hoạch" or "Vượt kế hoạch"; no "Sửa hạn mức", no cover, no "Cài đặt ngân sách"; the method switch is off. Ticks count for that month, categories for every month, and both leave the screen in it.

**Below 768px**
- The month and method over "Ngân sách" (24px), 44px search and bell, no avatar; the plan switch of F07 with "Ngân sách" current; the 44px month picker; the method switch scrolls sideways.
- The summary with its three figures in a row; the callout; every jar card open in one column; the income card; the category card, one select to a row; "Cài đặt ngân sách"; the phone bar.
- Settings are bottom sheets, with their text over the fields.

**States.** The header, the month picker, and the switch (off) stand while loading, over placeholders of the summary, the note, and three cards, also when another month is read. A failed read replaces them with its words and "Thử lại". The categories load and fail by themselves in their card.

### S05 Goals and funds

Rules: [ADR-052](decisions/ADR-052-redesign-goals.md), [ADR-036](decisions/ADR-036-goals-and-funds.md). Members read; only the owner sees writing controls.

**From 768px**
- Header: "Mục tiêu & quỹ" over a line on the auto-contribution day; below 1024px "Thêm giao dịch", whose hold opens quick add; "Tạo mục tiêu". Search and the bell are the side's.
- The fund card, padding 22: "Quỹ khẩn cấp · đủ sống x / n tháng" (a link to the fund), the amount (`text-display`), the target and the average; a 96px ring; an 8px `success` bar on `surface-3`; "Góp thêm", "Rút ra", "Sửa mục tiêu", and the projected month in a `success-soft` badge.
- "Tổng đang để dành" and "Tự góp mỗi tháng" (24px) with a count, in a 300px column from 1024px and side by side under the fund below it.
- Goal cards, two in a row and four from 1280px, padding 18: a 36px tile in the goal's tint, a 20px badge ("Cần góp thêm" on `warning-soft`, else `success-soft`); a 64px ring beside name (a link over the card), amount, "/ target"; rows "Hạn" and "Cần mỗi tháng"; "Tự góp 800k · ngày N" or "Chưa đặt tự góp" with the switch, which takes 44px to touch below 1024px.
- "Góp gần đây": rows with a 34px tile (`success-soft` in, `surface-2` out), "Góp vào …" or "Rút từ …", kind, wallet, day, and the signed amount. Beside it from 1024px, in 380px, the suggestion on `warning-soft` with "Tăng tự góp" and "Lùi hạn".

**Below 768px**
- "Mục tiêu" (24px) with 44px search, bell, and add; the plan switch of F07 with "Mục tiêu" current.
- The fund card (28px amount, 72px ring) with "Góp thêm" and "Rút ra"; goals as rows of at least 72px in one card: 52px ring, name, "saved / target", "Hạn mm/yyyy", badge; "Góp gần đây". No totals, no suggestion.

**One goal** (`/goals/{goalId}`)
- From 768px: the way "Mục tiêu & quỹ" › name, the name, "Mục tiêu có hạn" or "Quỹ khẩn cấp"; "Sửa", "Rút ra", "Góp thêm". A card with a 140px ring, name, amount (30px), "trên … · hạn …", and a badge; a card of rows "Tự góp", "Lấy từ", "Giữ tiền ở", "Cần để kịp hạn" (the fund: "Chi trung bình"). Beside them from 1024px, in the rest of the width: for a goal behind, the callout "Cần góp thêm để kịp hạn", and "Góp gần đây" with this goal's transfers among the latest ones.
- Below 768px, a sub-page: back, name (17px), edit; the two cards, "Góp gần đây", and 44px "Rút ra" and "Góp thêm". No callout.

**Forms.** A 520px dialog from 768px, a bottom sheet below.
- Goal: name; five looks as 44px tiles, the chosen one ringed in `primary`; the money field; "Tháng hạn" and "Năm hạn" (the fund: "Số tháng chi tiêu"); "Giữ tiền ở" with "Ví mới", and for it "Số đã có", "Tên ví mới", "Loại ví"; a `surface-2` panel with the switch "Tự góp" and, on, "Mỗi tháng" (with "Đủ để kịp hạn mm/yyyy"), "Ngày", "Lấy từ ví". An edit has a soft danger "Xóa mục tiêu", which asks in the alert dialog.
- "Góp thêm" and "Rút ra": a segment between the two, the money field, "Từ ví" and "Về ví" with the goal's own side fixed, "Hủy" and "Góp" or "Rút". A turn of the segment keeps the amount and shows the default wallet of that direction.

**States.** The header and the phone's segment stand while loading, with writing buttons off, over placeholders in the loaded order. A failed read says so with "Thử lại". Wallets that fail to read are said inside a form and under the rows that name them. An empty screen offers the fund with six months of the average spending, and on a phone "Tạo mục tiêu khác".

### S06 Debts

Rules: [ADR-053](decisions/ADR-053-redesign-debts.md), [ADR-037](decisions/ADR-037-debts.md). Members read; only the owner sees writing controls.

**From 768px**
- Header: "Nợ" (`text-h1`) over "Trả theo chiến lược {X} · cập nhật số dư từ sao kê mỗi tháng"; below 1024px "Thêm giao dịch", whose hold opens quick add; "Thêm khoản nợ". Search and the bell are the side's.
- Total card: "Tổng dư nợ · N khoản", the amount (30px), this month's payments in a `success-soft` badge, "Hết nợ dự kiến mm/yyyy"; a `surface-2` tile (12px) for each debt still owed, two in a row and three from 1024px: an 8px color square, name (a link over the tile), amount, "28%/năm · ưu tiên #1" or the due day; the projection chart; "Trả tối thiểu / tháng" and "Lãi còn phải trả".
- Beside it from 1024px, in 340px, and under it in two columns below: the next payment on `warning-soft` ("{tên} đến hạn dd/mm · còn N ngày", "Ghi nhận đã trả", "Nhắc tôi"), and "Trả thêm mỗi tháng" (22px) with what it saves and "Đổi số tiền".
- "Chiến lược trả nợ": the saving in `success`; two option cards, `radius-notice`, the chosen one `primary-soft` with a 2px `primary` border, a filled radio, and "Đang dùng"; each with its description, "Hết nợ", "Tổng lãi", and numbered order chips.
- "Các khoản nợ" from 1024px, a table: a 24px rank square (first `primary`), a 36px tile, name over kind and limit or lender, rate (the highest on `danger`) over "/năm", the share used or paid over a 6px bar, "Tối thiểu · hạn", amount. Below 1024px, rows: tile, name over rate and rank or due day, amount, bar. Paid debts last, "Đã trả xong", no rank.
- A card's bar takes the color of its look, a loan's is `success`; tracks are `surface-3`.

**Below 768px**
- "Nợ" (24px) with 44px search, bell, and add, no avatar; the plan switch of F07 with "Nợ" current.
- The total card without tiles; the next payment; "Chiến lược" with a two-way segment, the saving sentence, and a row "Trả thêm mỗi tháng · … ₫"; the rows in one card; the phone bar.

**One debt** (`/debts/{debtId}`)
- From 768px: the way "Nợ" › name, the name, "{kind} · ưu tiên #N theo {X}" or "{kind} · Đã trả xong"; "Sửa", and while something is owed "Ghi nhận đã trả". A card, padding 22: a 48px tile, "Dư nợ", the amount (28px), an 8px bar, the share, and the rate; a card of rows "Trả tối thiểu", "Ngày đến hạn", "Ngày sao kê" or "Bên cho vay", "Trả kỳ trước". Beside them from 1024px, in the rest of a 380px column: the next payment and the callout "Ưu tiên số N theo {X}" on `primary-soft`.
- Below 768px, a sub-page: back, name (17px), edit; the two cards, the priority callout, and a 44px full-width "Ghi nhận đã trả". No payment callout.

**The payment schedule** ([ADR-074](decisions/ADR-074-debt-payment-schedule.md)). A debt may carry up to 24 dated payments; members read them, only the owner edits.
- The card "Lịch trả" sits under the card of rows, in the same column and with the same padding. Its header has the title and, for the owner while something is owed, a soft "Sửa lịch" button; a Trả sau keeps the button when nothing is owed ([ADR-099](decisions/ADR-099-pay-later-owed-from-schedule.md)). A debt with no rows shows "Chưa có lịch trả" in `text-muted`, and the owner still sees "Sửa lịch".
- A row: the date dd/mm/yyyy, the amount right-aligned, and the state under the amount: "Còn {số tiền} ₫" in `text-muted`, "Đã trả đủ" in `success`, or "Quá hạn" in `danger` on a past row that has something left. The next row, the first with something left, has a `primary-soft` background (12px radius) and its date in medium weight. Rows are in date order, separated by a 1px `border`.
- The due card (the next payment on `warning-soft`) and the "Ngày đến hạn" row follow the next row: "{tên} đến hạn dd/mm · còn N ngày" and "Trả {số tiền} ₫ theo lịch trả." With a past next row the heading reads "{tên} quá hạn dd/mm" and the line in `danger`. When no row has anything left, they are the day-of-month words as before.
- In the debts list, a debt with a schedule says "Kỳ tới dd/mm" where the due day stood ("Tối thiểu · hạn" becomes "Kỳ tới dd/mm"); a past next row says "Quá hạn dd/mm" in `danger`. The tile of the total card says "Kỳ tới dd/mm" in place of the due day. In the priority callout, "Lãi cao nhất." is left out for a rank-one debt at 0%.
- The payment form starts from the amount due: the next row's left amount, at most what is owed.
- **The editor** is a form of this screen (a 520px dialog, a bottom sheet below 768px), titled "Sửa lịch trả · {tên}". Each row is a line of a date field (the product's date picker), a money field with a "₫" suffix, and a 44px icon button to delete it (its accessible name is "Xóa kỳ"). Under the lines, "Thêm kỳ" as a soft button, disabled at 24, and the counter "n / 24" in `text-muted`, right-aligned. The foot has "Hủy" and "Lưu lịch".
- The editor opens with only the rows that have something left, each at its left amount, in date order; an empty list is a valid save and clears the schedule. A date field on a past row shows its error as the field's red line and message; "Lưu lịch" is off while any line has an error or the money is 0. On a Trả sau, saving lines that add up to more or less than what was left moves the owed amount by the difference ([ADR-098](decisions/ADR-098-pay-later-schedule-moves-owed.md)), and on one that owes nothing the lines add up to what is owed ([ADR-099](decisions/ADR-099-pay-later-owed-from-schedule.md)); a save that the server refuses because the schedule changed since the editor opened says "Lịch trả vừa thay đổi. Đóng và mở lại để sửa." in the form.
- Errors, under their field in `danger` text: "Ngày này đã có trong lịch." for a repeated date, "Chọn ngày từ hôm nay trở đi." for a past date, "Số tiền phải lớn hơn 0." for no amount; the counter row says "Tối đa 24 kỳ." at the cap. A refusal from the server shows in the form's alert, as the other forms do.

**Forms.** A 520px dialog from 768px, a bottom sheet below. Looks: card peach, vehicle mint, book violet, gift pink.
- Debt: for a new one a segment of the four kinds, "Thẻ tín dụng", "Vay trả góp", "Vay cá nhân", "Trả sau", sharing the width at every size; name; the four looks as 44px tiles, the chosen one ringed in `primary`; the fields of the kind, money with a "₫" suffix; "Dư nợ hiện tại"; "Lãi suất (%/năm)" and "Trả tối thiểu"; "Ngày sao kê" and "Ngày đến hạn" ("Linh hoạt" for a personal loan and a Trả sau). An edit has a soft danger "Xóa khoản nợ", which asks in the alert dialog.
- **Trả sau** ([ADR-076](decisions/ADR-076-debt-pay-later-kind.md)), a buy-now-pay-later account kept like a card: the wallet field "Ví trả sau" lists the free credit wallets and "Ví trả sau mới", which asks only "Tên ví trả sau" (no limit field); no statement day, lender, or principal; on a new one the owed field reads "Dư nợ hiện tại (không bắt buộc)" over "Để trống nếu chưa nợ; khi đó dư nợ là tổng lịch trả bạn nhập." ([ADR-099](decisions/ADR-099-pay-later-owed-from-schedule.md)); "Lãi suất (%/năm)" starts at 0; "Trả tối thiểu (không bắt buộc)"; "Ngày đến hạn" with "Linh hoạt". It also has "Ngày phát hành hóa đơn" ([ADR-077](decisions/ADR-077-debt-pay-later-purchase.md)), a select of "Không có", "Ngày 14", "Ngày 24", beside "Ngày đến hạn"; with a bill day the due day shows "Ngày 10" (for 24) or "Ngày 1" (for 14) and is disabled, with the caption "Theo ngày phát hành hóa đơn" in `text-muted` under it. On its page the row "Ngày phát hành hóa đơn" stands where a card has "Ngày sao kê". A new one starts with the card look. Right after a new Trả sau is saved, the same dialog or sheet becomes its editor "Sửa lịch trả · {tên}" with no lines; "Hủy" closes it and leaves the debt with no rows.
- A Trả sau shows its kind as "Trả sau" wherever a kind is named. With a wallet limit its bar and share are a card's; without one it has no bar and its share reads "—", in the list, the table, the tile, and its page.
- "Ghi nhận đã trả · {tên}": the money field with "Tối đa … ₫", "Trả từ ví", for a loan "Danh mục chi", a note on `primary-soft` about what the payment writes, "Hủy" and "Ghi nhận". A Trả sau has no category, as a card, and its note says the payment is a transfer into its wallet.
- A reminder of a Trả sau, in the notification list and by email, says "Cần trả {số tiền} trước hạn."
- **"Mua trả sau"** ([ADR-077](decisions/ADR-077-debt-pay-later-purchase.md)): on the page of a Trả sau, for the owner, a soft button in the header of the card "Lịch trả", before "Sửa lịch", at every width. It opens a form of this screen (a 520px dialog, a bottom sheet below 768px) titled "Mua trả sau · {tên}": "Tên món" (input), "Danh mục" (the expense categories), "Giá món" (money with "₫"), "Ngày hoàn thành đơn" (the date picker, today at first, no later day) with the caption "Ngày bấm Đã nhận được hàng, hoặc 3 ngày sau khi giao thành công." in `text-muted`, and "Số kỳ", a select of 1, 2, 3, 6, 12, 18, 24 kỳ.
- Under them the installments, each a line like the schedule editor's: "Kỳ n", a date field and a money field with "₫", no delete button. Without a bill day the dates start empty, and a caption under the lines says "Chọn ngày phát hành hóa đơn ở Sửa khoản nợ để tự tính ngày." in `text-muted`. A date before today shows "Chọn ngày từ hôm nay trở đi." under its field; two lines on one date show "Ngày này đã có trong đơn." on the second.
- Under the lines, a summary row in `text-small`: "Tổng các kỳ" with the sum right-aligned, and, when it passes the price, "Phí trả góp" with the difference and then the select "Danh mục phí". A sum below the price shows "Tổng các kỳ phải ít nhất bằng giá món." in `danger` and turns "Lưu" off. The foot has "Hủy" and "Lưu"; the toast says "Đã ghi khoản mua trả sau".
- "Trả thêm mỗi tháng": the money field, then "Hiện tại" and "Nếu trả thêm", each "Hết nợ mm/yyyy", or "Chưa tính được" alone for a month that cannot be counted. A typed 0 is no extra amount.

**States.** The header and the phone's segment stand while loading, with writing buttons off, over placeholders in the loaded order. A failed read says so with "Thử lại". Wallets and categories that fail to read are said inside a form, with "Thử lại".

### S07 Settings and AI providers

**The page "Cài đặt"** (`/settings`, [ADR-084](decisions/ADR-084-navigation-by-task.md)). From 768px "Cài đặt" (`text-h1`) and below 1024px "Thêm giao dịch"; below 768px a sub-page whose back leads to "Tài khoản". A card of rows over lines, each at least 56px with a 36px `primary-soft` icon box and a 17px icon, the title in `text-body` 600: "Nhà cung cấp AI" (`Cpu`, "Kết nối mô hình để nhập nhanh bằng câu tự nhiên.") and "Thông báo" (`Bell`, "Cảnh báo ngân sách, nhắc hạn trả nợ và email."), each with its line in `text-caption` `text-muted` and a chevron; "Giao diện" (`SunMoon`) with "Sáng", "Tối", "Hệ thống" in the row, while the theme choice is open; then "Ngôn ngữ" (`Languages`) with the segmented control "Tiếng Việt" and "English", each in its own language, while the language choice is open ([ADR-090](decisions/ADR-090-multi-language.md)). A choice the account does not take says "Chưa lưu được ngôn ngữ. Vui lòng thử lại." in a compact toast.

**The page "Tài khoản"** (`/account`, the phone tab). Below 768px "Tài khoản" (17px) alone, with the phone bar; from 768px "Tài khoản" (`text-h1`) and below 1024px "Thêm giao dịch", and no entry of the side is current. A card with a 40px avatar, name, and email; "Không gian" (`text-overline`) over a card of 56px rows, each with a 36px icon box of `radius-icon`: the current workspace with `Check` on `primary-soft` and "(đang dùng)", each other one with its initial in `text-small` 700 `text-2` on `surface-2`, and "Tạo không gian mới" with `Plus` on `primary-soft`, off at 5 owned; a card of the rows of `/settings`: "Ví" (while the wallets are open) and "Cài đặt", then "Đăng xuất" over a line.

The AI providers ([ADR-054](decisions/ADR-054-redesign-ai.md)) and the notification settings ([ADR-055](decisions/ADR-055-redesign-notifications.md)). Provider rules: [ADR-019](decisions/ADR-019-ai-provider-calls.md), [ADR-020](decisions/ADR-020-ai-providers-screen.md), [ADR-021](decisions/ADR-021-ai-parse-chain.md), [ADR-023](decisions/ADR-023-quick-add-ai-states.md), [ADR-024](decisions/ADR-024-ai-monthly-figures.md), [ADR-026](decisions/ADR-026-provider-empty-wallet.md), [ADR-096](decisions/ADR-096-quick-add-model-only.md). The status words of a last call are listed in ADR-020.

**From 768px**
- Header: the way "Cài đặt" › "Nhà cung cấp AI", the title, a line; below 1024px "Thêm giao dịch", whose hold opens quick add; "Thêm nhà cung cấp" (at 5: off, "Tối đa 5 nhà cung cấp"). There is no bell and no settings card.
- Three figure cards (22px): parses of the month, correct without edits, average time.
- The failure notice on `danger-soft` with "Cập nhật key" or "Sửa".
- "Thứ tự dự phòng khi nhập nhanh": draggable `surface-2` tiles (12px) with a grip, a number, the name, and a status badge, arrows between, wrapping; the explanation under it.
- "Nhà cung cấp đã thêm" with "Đang dùng N trên tối đa 5 nhà cung cấp": rows of at least 72px with a 40px letter tile tinted by protocol (Gemini sky, OpenAI-compatible violet, Anthropic peach), name and status badge, "{protocol} · {model} · •••• {last4} · {URL}", the switch, "Kiểm tra", and edit.

**Below 768px**
- Sub-page header with back (to the previous screen, else "Cài đặt"), title (17px), and a 44px add; the line; one card "Tháng N" with three figures; the failure notice; "Thứ tự dự phòng" ("Giữ và kéo") as rows, the explanation, "Đã thêm · N/5" rows that open the form. No bottom bar.

**The form** opens by `?provider=` as a 520px dialog or a bottom sheet: "Chuẩn API" segments "OpenAI", "Anthropic", "Gemini"; name; base URL with its hint; API key (reveal button, no autofill) beside the model, each on its own line when a key is stored; "Độ sáng tạo" (hidden for Anthropic) and "Chờ tối đa"; in an edit "Bật" and a soft danger "Xóa nhà cung cấp", which asks in the alert dialog; the test result on `success-soft` or `danger-soft`; the key and free-text note; "Kiểm tra kết nối", "Hủy", and save.

**No profile:** the figures, a card "Chưa kết nối AI" with "Thêm nhà cung cấp", and from 768px three step cards. **States.** The header stands while loading, with add off, over placeholders in the loaded order. The list and the figures fail by themselves, each with "Thử lại".

**Notification settings** (`/settings/notifications`; rules in [ADR-038](decisions/ADR-038-notifications.md))
- From 768px: the way "Cài đặt" › "Thông báo", the title, "Chọn điều FinTrack báo cho bạn trong ứng dụng và qua email.", below 1024px "Thêm giao dịch". There is no bell and no settings card.
- Below 768px, a sub-page: back (to the previous screen, else "Cài đặt"), "Thông báo" (17px), the line. No bottom bar.
- A column of at most 720px: while the address is unverified, a `warning-soft` note "Email chưa được xác thực" naming the address, "Xác thực để bật thông báo qua email.", and a primary "Gửi lại email xác thực" (44px below 768px), and each email switch off, disabled, over "Cần xác thực email" ([ADR-063](decisions/ADR-063-redesign-password-reset.md)); a card for each type: title, description, and rows of at least 52px with a 16px icon, "Trong ứng dụng" or "Email", and the switch.
- Placeholders of the two cards while loading; a failed read says so with "Thử lại". Switches are off while a change is sent.

### S08 First run

Each empty screen has one main next step and a short plain explanation. Neutral wording; no celebration of having no data.

**Budget setup** (rules in [ADR-105](decisions/ADR-105-budget-calendar-month.md) and [ADR-051](decisions/ADR-051-redesign-budget.md)): one screen that types nothing.
- From 768px: "Thiết lập ngân sách" over "Chọn cách chia thu nhập. Đổi được bất kỳ lúc nào, dữ liệu chi tiêu giữ nguyên.", primary "Bắt đầu với {method}".
- The income card of S04 for the current month, full width: its ticks save before there is a plan, and the split below follows them.
- Method cards, `radius-card`, padding 18, in four columns from 1024px, two from 768px: an 18px radio, name, "Khuyên dùng" on the six jars, description, an 8px strip of parts, "Hợp với: …". The chosen card is `primary-soft` with a 2px `primary` border.
- "Xem trước · {method} với {income}" and tiles with a color mark, name, amount, and share "mỗi tháng", six in a row from 1024px, three from 768px, two below.
- On a phone the line over the title is "Chọn cách chia thu nhập", the cards stand in one column, and the start button is full width and sticks above the bar. The button is on without any income too.

**No transactions** ([ADR-049](decisions/ADR-049-redesign-transactions.md); also on the overview): one card, centered: a 52px `primary-soft` icon box, "Chưa có giao dịch nào", one explanation, primary "Thêm giao dịch", a quick-add field of at most 420 by 48px "Gõ thử: cf 35k momo" with a `primary` stroke and halo, sample chips, and the line "Nhập sao kê ngân hàng" with "Sắp có".

**No debts** (rules in [ADR-053](decisions/ADR-053-redesign-debts.md) and [ADR-037](decisions/ADR-037-debts.md)): one card, centered: a 52px `primary-soft` icon box, "Không có khoản nợ nào", one explanation, primary "Thêm khoản nợ", and from 768px the chips "Thẻ tín dụng", "Vay trả góp", "Vay cá nhân", "Trả sau", which open the form of that kind. A member reads words only. Recurring rules use an empty state too ([ADR-035](decisions/ADR-035-recurring-rules-screen.md)); the goals offer their fund instead (S05).

### S09 Sign-in, sign-up, and email verification

Rules: [ADR-056](decisions/ADR-056-redesign-auth.md) and [ADR-063](decisions/ADR-063-redesign-password-reset.md). `/sign-in`, `/sign-up`, `/verify-email`, `/forgot-password`, and `/reset-password` stand outside the shell, on `bg`. A session leads to the overview, except on `/reset-password`, which a signed-in user keeps.

**From 1024px.** Two columns at least the height of the window. The panel, on `band` with `radius-sheet`, 16px from the edges, padding 48: the app icon at 40px beside "FinTrack"; "Gõ như nhắn tin, sổ chi tiêu tự cập nhật." over a line, up to 440px wide; "© {year} FinTrack" at the foot; two circles of 420 and 360px in `band-glow` and `band-glow-soft`. Beside it, a 560px column with the screen in the middle, up to 400px wide.

**Below 1024px.** One column, up to 400px wide and centered, padding 32 above and below and 20 at the sides, from the top: the app icon at 36px beside "FinTrack", then the screen. No panel.

**A screen.** The title (`text-h1`; 28px from 1024px) over a line, and 28px under them the form, 16px between its parts: fields, a 44px full-width main button, and a line with the way to the other screen, whose link is at least 44px high. Below 768px fields are 44px high.

**Language** ([ADR-090](decisions/ADR-090-multi-language.md)). While the choice is open, the segmented control "Tiếng Việt" and "English" stands centered under every screen, 28px below it. It changes the screen at once and is remembered on the device.

**Google sign-in** ([ADR-072](decisions/ADR-072-google-oauth.md)). When configured, sign-in and sign-up put the 44px, full-width secondary action "Tiếp tục với Google" below the main button and before the link to the other screen, with Google's "G" before the text ([ADR-073](decisions/ADR-073-google-logo.md)). The spinner replaces the "G" while starting the redirect. Show a danger callout on failure, without provider details, and keep the email form available.

**Callout.** `radius-notice`, padding 14 and 16, a stroke at 30% of its tone, a tile on `surface`, a title in 14px 600, and what follows in 13px.
- Danger (`danger-soft`, a 30px tile): a failed sign-in, sign-up, or resend, with the product's message; after an unverified sign-in the underlined "Gửi lại email xác thực" stands under the message, outside the alert. On `/verify-email` with an error, the message of the link's error code over "Nhập email để nhận liên kết mới.".
- Primary (`primary-soft`, a 32px tile): "Đã gửi tới {email}" on "Kiểm tra hộp thư của bạn", over "Mở liên kết trong email để xác thực rồi đăng nhập.", then a secondary resend button and "Quay lại đăng nhập".
- Success (`success-soft`, a 32px tile): "Xác thực thành công" on "Email đã được xác thực", over its line, then "Đăng nhập" in the look of the primary button.

**States.** While the session is read, `/verify-email` says "Đang kiểm tra xác thực" over placeholders of a callout and a button. A sending button spins. Long addresses wrap.

**Forgot and new password** ([ADR-063](decisions/ADR-063-redesign-password-reset.md)).
- On sign-in, "Quên mật khẩu?" is a `primary` link on its own line under the password field, at its end, 44px to touch.
- `/forgot-password`: "Quên mật khẩu", its line, "Email", "Gửi liên kết đặt lại", and "Nhớ ra rồi? Đăng nhập". Sent: "Kiểm tra hộp thư của bạn", a primary callout "Nếu {email} có tài khoản FinTrack" over the 30 minutes and the spam folder, a secondary button "Gửi lại sau {n} giây" (off, 45 seconds) then "Gửi lại liên kết", and "Quay lại đăng nhập".
- `/reset-password`: "Đặt mật khẩu mới" over "Sau khi đổi, mọi phiên đăng nhập sẽ kết thúc.", "Mật khẩu mới" with the caption "Ít nhất 8 ký tự.", "Nhập lại mật khẩu", "Đặt lại mật khẩu". Done: a success callout "Đã đặt mật khẩu mới", then "Đăng nhập" in the look of the primary button. An unusable link: "Không đặt lại được mật khẩu", a danger callout, "Gửi liên kết mới" in the primary look, and "Quay lại đăng nhập".

Remember me and the eye in a password field are drawn and not built.

### S10 Wallets

`/wallets`, from Ví of the side and of "Tài khoản", and from "Quản lý ví" of the overview. Rules: [ADR-065](decisions/ADR-065-redesign-wallets.md), [ADR-066](decisions/ADR-066-redesign-wallet-archive.md), and [ADR-067](decisions/ADR-067-redesign-balance-adjustment.md).

**From 768px**
- Header: the way "Tổng quan" › "Quản lý ví", the title, "{n} ví đang dùng", with " · {m} ví đã lưu trữ" while any is; secondary "Chuyển ví" and primary "Thêm ví".
- Three figure cards in a row: "Tổng tài sản · N ví", "Tiền dùng hằng ngày" over the names of the types it sums, "Tiết kiệm"; figures in `text-amount`. The total card has the change of S01 under its figure ([ADR-069](decisions/ADR-069-redesign-overview-changes.md)).
- A row says "{change} tháng này" in `text-caption` 600, `success` for a gain, `text-2` for a loss, `text-muted` at 0: from 1024px in the column "Thay đổi" after the balance, below that under the balance.
- The card "Đang dùng" with "Kéo để đổi thứ tự hiển thị": rows of at least 68px over lines, each a grip, a 40px tile of the wallet's color with its initial ("₫" for cash) in `radius-icon`, the name, the type badge, "•••• {last4}" or "—", the balance, and a 32px "Sửa" button. From 1024px these stand in columns under `text-overline` heads; below, the type and the digits stand under the name. An uncounted wallet says "Không tính vào tổng tài sản" under its name. For the owner, a row ends in a 32px "⋯" whose menu holds "Lưu trữ ví".
- Under it, while any wallet is archived, the card "Đã lưu trữ". Its title is a button with a 16px `text-muted` chevron at the end, which turns down while open; the card is closed when the screen opens. Open, it shows "Không chọn được cho giao dịch mới. Giao dịch cũ giữ nguyên." over rows of at least 64px with no grip, the tile at 60% opacity, the name over "Lưu trữ MM/YYYY", the type badge and digits in their columns, the balance, and for the owner a 34px "Khôi phục".

**Below 768px**
- Sub-page header with back (to the previous screen, else "Tài khoản"), title (17px), and a 44px add; the figure card of the total, with the pill and "so với dd/MM"; one card of rows: a 44px grip, the tile, the name over "{type} · •••• {last4}" ("Tiền mặt · Không có số thẻ" for cash), and the balance over its change, `success` for a gain and `text-muted` otherwise. A press on a row edits. No bottom bar.
- "Đã lưu trữ" is a 44px button of a `text-small` 600 `text-muted` label and the same chevron, closed when the screen opens; open, its own card stands under it, with a 44px "Khôi phục". The form "Sửa ví" has a full-width secondary "Lưu trữ ví" over its actions, for the owner.

**Archive.** A 440px alert dialog with a neutral icon box: "Lưu trữ ví “{name}”?" over "Ví sẽ ẩn khỏi lựa chọn khi thêm giao dịch. Giao dịch cũ giữ nguyên.", then "{n} lịch định kỳ dùng ví này sẽ tạm dừng cho tới khi bạn đổi ví." and "{m} mục tiêu lấy tiền từ ví này sẽ tắt góp tự động." for counts above 0; "Hủy" and primary "Lưu trữ ví". While it reads, a placeholder line, with the confirm off. A refusal is titled "Chưa lưu trữ được ví “{name}”", says why, and offers "Đóng". Counts that changed are said on `warning-soft` over the new text.

**The order** changes by the grip: a drag, a hold on a touch screen, or Space, the arrows, and Space. The row in motion takes `shadow-overlay`. A refused order goes back, with an error toast and "Thử lại".

**The form** is a 520px dialog or a bottom sheet: "Thêm ví" over its line, or "Sửa ví". "Loại ví" segments "Ngân hàng", "Ví điện tử", "Tiền mặt", "Tiết kiệm" (a credit wallet shows "Thẻ tín dụng" in a disabled field); "Tên ví" beside "4 số cuối", which cash lacks; in a new one "Số dư ban đầu", the money field, and in an edit of a wallet that is not credit "Số dư hiện tại" with "Đổi số dư sẽ tạo một giao dịch điều chỉnh để lịch sử vẫn khớp."; "Màu thẻ", seven 32px swatches in `radius-icon`, the shown one ringed in `primary`; the switch "Tính vào tổng tài sản" with "Tắt cho ví giữ hộ hoặc ví chung."; a `surface-2` preview (12px) with a 36px tile, the name, the type and digits, and the balance; "Hủy" before "Thêm ví" or "Lưu". The wallet fields of the transaction and rule forms end in the action row "Thêm ví".

**States.** The header stands while loading, with its actions off, over placeholders of the figures and the rows. A failed read says "Không thể tải danh sách ví." with "Thử lại".

### S11 Admin app

Built in `apps/admin`; production runs it only while the `admin` profile of `infra/docker-compose.yml` is on. The app of its own for admins ([admin portal spec](specs/admin-portal.md), [ADR-089](decisions/ADR-089-admin-access.md)). The spec holds its copy. It uses the tokens and components above and has no F07 shell, command palette, bell, or workspace.

**Sign-in.** The one column of S09 below 1024px, at every width, with no panel: "FinTrack Quản trị" beside the app icon, "Đăng nhập quản trị", "Email", "Mật khẩu", a 44px full-width primary "Đăng nhập", and the sign-in note in `text-caption` `text-muted`. A failure is the danger callout of S09. No Google button and no sign-up link. While the language choice is open, the segmented control "Tiếng Việt" and "English" stands centered at the end of the column and is remembered on the device; signed in, the admin app follows the language of the account, which it does not change ([ADR-090](decisions/ADR-090-multi-language.md)).

**Not an admin.** The same column with the line of the spec and a full-width secondary "Đăng xuất".

**Header.** A `surface` bar with a `border` stroke under it: the app icon at 32px, "FinTrack Quản trị", and at the end the "Giao diện" segmented control ("Sáng", "Tối", "Hệ thống") and a ghost "Đăng xuất". Below 768px the control and the button stand on a second line. Content is up to 1136px, with page margins of 32px, or 16px below 768px.

**Users** (`/`)
- The title "Người dùng", a search field "Tìm theo tên hoặc email", and the chips "Tất cả", "Quản trị viên", "Đã vô hiệu hóa", "Chưa xác thực", one pressed at a time.
- One card of rows over lines, each at least 64px: the name over the email, the role badge for an admin, the status badge, and the created date. From 1024px these stand in columns under `text-overline` heads "Tên", "Vai trò", "Trạng thái", "Ngày tạo". A press opens the user. The address keeps the search and the filter, so the way back from a user restores them.
- "Xem thêm" under the rows while there are more.

**Badges.** "Đang hoạt động" on `success-soft`; "Đã vô hiệu hóa" on `warning-soft`; "Chưa xác thực email" and "Quản trị viên" on `surface-2`. A disabled account shows only "Đã vô hiệu hóa".

**User** (`/users/:userId`)
- A link "Người dùng" back to the list, and the title "Thông tin người dùng".
- A card of labelled fields, in two columns from 768px: those of the spec, with the reason only while disabled. A value the account does not have reads "—".
- A card of actions: "Vô hiệu hóa" or "Kích hoạt lại", "Đăng xuất mọi thiết bị", and "Cấp quyền quản trị" or "Thu hồi quyền quản trị", all secondary, full width below 768px.
- An action the rules refuse is off, with the reason in `text-caption` `text-muted` under it: on your own account every action, with the `SELF_ACTION` line; "Vô hiệu hóa" on another admin; "Cấp quyền quản trị" on an unverified or disabled account.

**Confirm.** The confirm dialog of F05 with a neutral icon box, "Hủy", and a primary button that repeats the action. Disabling deletes nothing, so it is not `danger`. "Vô hiệu hóa" adds the field "Lý do (chỉ quản trị viên thấy)", optional, at most 200 characters. A refusal stays in the dialog as a `danger-soft` notice. Success closes it and shows a compact toast.

**States.** Each region loads with skeletons and fails by itself with "Thử lại" (F05). No match shows the empty state on `surface-2`, "Không tìm thấy người dùng nào.".

## Verification checklist

- The screen matches its section here, and the component patterns it uses, at 1440px and 390px, in Light and Dark. Deviations are recorded in an ADR.
- Colors come from tokens in `packages/ui/src/theme.css`; font sizes and radii come from the tokens or the lists above.
- Every rule for every screen is met, apart from the exceptions that the rule names or that an ADR records.
- UI copy comes from the dictionaries, reads right in Vietnamese and in English at 390px, and contains no emoji.
- Self-audit:
  - Type: weights and sizes follow the tables; no weight above 700.
  - Color: tint pairs are not mixed; secondary text suits its ground; no red expenses.
  - Composition: reuses the grid and card patterns; no new surface style, border, or shadow beyond the rules above.
  - Interaction: hover, focus, disabled, loading, empty, and error states exist; every control does something or is visibly off.
  - Truth: copy claims only what happened (for example, no AI claim when no provider read the text); no invented figures.
  - Responsive and access: 44px targets, keyboard reach, accessible names, text beside color and beside the pace marker.
