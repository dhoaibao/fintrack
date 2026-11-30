# FinTrack · Design standard

Shared UI design standard for FinTrack.

- Original canvas (private): https://claude.ai/artifact/AXkfbQhGTZJF5jfTQ7kKBF
- Architecture and technology: https://claude.ai/artifact/S8yv33zCwxDohNC5tPxZjp

## Source of truth

The canvas source in [`design-assets/canvas/`](design-assets/canvas/canvas.json) is the design source of truth ([ADR-004](decisions/ADR-004-design-source-of-truth.md)). Snapshot: artifact version `1795678752-3070`, retrieved 2026-11-26.

- The canvas wins over `theme.css` and the text in this document. When one of them disagrees with it, follow the canvas and fix the other.
- `tokens/theme.css` is how canvas values reach code. Take values from its tokens. Where the canvas uses a font size or radius outside the token scale, use the canvas value. If the canvas uses a color with no token, add the token to `theme.css` first. Do not invent values that appear in neither.
- The repository snapshot is authoritative. A change made in the online canvas takes effect only after it is synced into the repository.
- Do not edit files in `design-assets/canvas/` by hand. To sync: read `project/` from the canvas, replace these files with it, check `theme.css` against the new values, and update the snapshot version and date above.

Each `.dc.html` file is one artboard: markup with inline styles, plus a script block holding sample data and state variants. Read it as source. It references the canvas runtime (`support.js`), which is not in the repository, and the repository holds no rendered images. To see an artboard, open the original canvas linked above, and note that it may have changed since the snapshot. Page headers, section labels, and device frames present the artboard and are not necessarily product UI.

The product UI is in Vietnamese. Quoted Vietnamese strings in these docs are literal UI copy or sample input; do not translate them in the product.

## Structure

```
docs/design-assets/
├─ canvas/        source of truth: canvas.json (index) + one .dc.html per artboard
└─ tokens/
   └─ theme.css   shadcn/ui variables + @theme for Tailwind CSS v4
```

Screen files in `canvas/` come in `-Desktop` and `-Mobile` pairs. The product widths are 1440px for desktop and 390px for mobile.

| Code | Name | Canvas file (`.dc.html`) | Build phase |
| --- | --- | --- | --- |
| F01 | Tokens | `C-Tokens` | 1 |
| F02 | Controls: button, input, tab, chip, switch, badge | `C-Controls` | 1 |
| F03 | Finance cards: hero, income/expense, jar, wallet, goal, AI card | `C-Cards` | 1 (hero, income/expense) · 2–3 (the rest) |
| F04 | Lists, tables, filters, date range picker | `C-Lists` | 1 |
| F05 | Toast, inline notice, dialog, sheet, empty/error/loading states | `C-Feedback` | 1 |
| F06 | Charts | `C-Charts` | 3 |
| F07 | Desktop + mobile app shell, command palette | `C-Shell` | 1 |
| S01 | Overview | `S-Overview-*` | 1 (reduced) · 3 (full) |
| S02 | AI quick add | `S-QuickAdd-*` | 2 |
| S03 | Transactions | `S-Tx-*` | 1 |
| S04 | Budget | `S-Budget-*` | 3 |
| S05 | Goals and funds | `S-Goals-*` | 3 |
| S06 | Debts | `S-Debts-*` | 3 |
| S07 | Settings · AI providers | `S-AI-*` | 2 |
| S08 | First run | `S-Empty-*` | 1 |

## Non-negotiable rules

- **Font weight:** 800 only for money amounts of 36px and above. 700 for headings, money amounts in cards and rows, and jar names. 600 for labels, buttons, chips, and tabs. 500 for body text and secondary lines.
- **Secondary text:** use `ink-500` (#64748B) only on a white background. On a gray or tinted background use `ink-600` (#475569). Never use `ink-400` for text on a light background. On the dark toast, the secondary line is `ink-400` ([ADR-007](decisions/ADR-007-overlay-components.md)).
- **Money amounts:**
  - The ₫ symbol is a separate span, about 60% of the number's size, colored `ink-500` (`--hero-currency`, #C0D5FD, on the hero).
  - Use a true minus sign "−", a dot as the thousands separator, and `tabular-nums`.
  - Income is `success-fg`; expenses use the normal text color. Do not color expenses red.
- **Control heights:** buttons are 36, 48, or 56px; inputs are 48px. On mobile the 44px touch target minimum still applies.
- **Dates:** `dd/mm/yyyy`; weeks start on Monday. The default timezone is Asia/Ho_Chi_Minh; the workspace timezone applies ([ADR-002](decisions/ADR-002-money-and-tenancy.md)).
- **Cards:** flat, white on the `ink-bg` background, no border, no shadow, 28px radius. Shadows are only for overlay layers.
- **Selected items:** tabs, chips, and select buttons use an `ink-900` background with white text.
- **Secondary actions:** every secondary action, including neutral round icon buttons, uses `--secondary` (#E2E8F0), even where an artboard draws #F1F5F9 ([ADR-006](decisions/ADR-006-design-system-foundation.md)).
- **Category and jar colors:** always use a tint pair (background and text of the same name). Do not mix pairs.
- **Charts:** assign colors in order from `chart-1` to `chart-7`, bound to a fixed category; they do not change when filtering. Orange, sky, and green always come with a text label.
- **Category proportions:** use a segmented bar (28px high, 4px gap, 6px radius), not a donut.
- **Mobile:** touch targets of at least 44px. The bottom bar is a floating white pill; the active item shows its text, the others show only an icon; the Add button is separate, on the right.
- **Budget pace:** always include a line of text ("Còn dư 2,33 tr so với nhịp", meaning 2.33 million under pace, or "Vượt nhịp 106.000 ₫", meaning 106,000 ₫ over pace); never show only the marker.

## Verification checklist

- The screen matches its canvas artboard at 1440px and 390px.
- Colors come from tokens in `docs/design-assets/tokens/theme.css`; font sizes and radii come from the tokens or from the canvas artboard.
- Every non-negotiable rule above that applies to the screen is met, unless the canvas shows otherwise.
- UI copy is in Vietnamese and contains no emoji.

## Open questions

These are differences inside the canvas, or between the canvas and the rules above. Resolve each one before building the affected element.

None is open. The last one, `ink-400` month labels in F06, is settled by [ADR-039](decisions/ADR-039-overview.md#the-screen-5d): chart month labels on a light background use `ink-500`.
