# ADR-007: Overlay components

- Status: Accepted; [ADR-057](ADR-057-one-look.md) supersedes the look of the toast and removes the `Sheet` component.
- Date: 2026-11-26
- Supersedes: —

## Context

[Phase 1, section 2](../specs/phase-1-foundation.md) also needs Tabs, Toast with "Hoàn tác", Dialog, and Sheet. Building them raised points that [ADR-004](ADR-004-design-source-of-truth.md), [ADR-006](ADR-006-design-system-foundation.md), the canvas, and `theme.css` do not settle:

- These components need behavior that is easy to get wrong: focus trapping and return, Escape, scroll locking, arrow-key movement between tabs, and screen reader announcements.
- The canvas draws the secondary line of a toast in `#64748B` on `#0F172A`, a contrast of 3.75:1. 13px text needs 4.5:1.
- The canvas dims the page behind an overlay with `rgba(15,23,42,0.45)` (`S-QuickAdd-Mobile.dc.html:26,45`), and `theme.css` has no token for it. The `#64748B` frames behind the F05 dialog and sheet are only artboard backgrounds.
- The mobile toast in S02 has no close button, but an error toast does not close by itself.

## Decision

### Behavior from Radix

- Behavior comes from Radix: `@radix-ui/react-dialog` (Dialog and Sheet), `@radix-ui/react-tabs`, and `@radix-ui/react-toast`. Only `packages/ui` depends on them.
- Styling is written by hand from the canvas, as ADR-006 sets out. The shadcn CLI is not used.
- A confirm dialog gets the `alertdialog` role through an option on the dialog content, which also stops a click outside from closing it. It opens with the focus on its cancel button, or on the panel when it has none or the button is disabled, so Enter cannot confirm by accident and the focus stays inside. `@radix-ui/react-alert-dialog` is not added.

### Scrim

`theme.css` gains `--scrim: rgb(15 23 42 / 0.45)`. Dialog and Sheet share it.

### Toast

From the F05 rules (`C-Feedback.dc.html:157-160`):

- A toast closes after 4 seconds, or after 8 seconds with a countdown bar when it offers "Hoàn tác".
- An error toast does not close by itself and always has an action.
- At most 3 toasts show, with the newest at the bottom.
- On desktop they sit in the middle of the bottom edge. On mobile they sit above the bottom navigation, 104px from the bottom and 16px from each side (`S-QuickAdd-Mobile.dc.html:88-91`). While a modal dialog or sheet is open they are at the top instead (superseded by [ADR-027](ADR-027-toast-placement-and-key-hints.md)).

Added to those rules:

- The timer and the countdown bar pause while the pointer is over the toasts or focus is inside them, and run again when neither holds. Radix alone does not keep to this: it resumes when focus leaves with the pointer still there, or when the window gets focus back with either still there, it listens only while a toast is up, and it looks only for pointer movement, so it misses a toast that appears under a still mouse. So the toast stack sets Radix's pause to match the pointer and focus, after each resume, whenever the toasts change, and when the browser reports a mouse or pen over a toast. It does that with `pointermove` and `pointerleave` events of its own. Radix starts listening a few renders after a toast appears and does not say when, so the stack sends them again, up to 20 times 10ms apart, until `onPause` or `onResume` shows that Radix followed. A Radix upgrade must keep honoring both events; `toast.spec.tsx` fails if it stops.
- A toast removed from code while it holds focus, by `dismiss()` or by a fourth toast, hands the focus to the toast list first.
- The secondary line is `ink-400` (#94A3B8, 6.96:1). This is an exception to ADR-004. The rule against `ink-400` text now covers light backgrounds only.
- Below the `sm` breakpoint, a toast that closes by itself has no close button, as in S02. An error toast has a 44px one. From `sm` up, every toast has the 32px close button of F05.
- A toast stays above a dialog or sheet and can be used there without closing it. Radix turns pointer input off below a modal overlay, which would let a click on "Hoàn tác" reach the button under the toast, so a toast overrides that.
- When a toast with focus closes, Radix moves the focus to the toast list, which keeps the other toasts paused. A keyboard user gets that. After a click, tap, or swipe, the toast gives up the focus first, so the others run again.

### States the canvas does not show

- The solid danger button turns `danger-fg` when hovered or pressed.
- A fourth toast closes the oldest one.
- A swipe to the right dismisses a toast; a swipe never presses the button it starts on, and a called-off swipe that falls short leaves the toast open.
- Toasts, dialogs, and sheets have no enter or exit animation.
- The countdown bar still runs when the user prefers reduced motion, because it shows the time left.
- Desktop toasts sit 24px above the bottom edge, except over a modal dialog or sheet (superseded by [ADR-027](ADR-027-toast-placement-and-key-hints.md)).
- A dialog is 400px wide, or the screen width minus 32px when that is smaller.
- A sheet is 400px wide, or the screen width when that is smaller, and its top stays at least 64px below the top of the screen.
- A tab list that does not fit scrolls sideways, and its ends stay round.
- A toast that appears while a dialog or sheet is open takes the first Escape; the second one closes the overlay.
- The toast region is named "Thông báo" and the close buttons "Đóng".

## Consequences

- `packages/ui` carries the Radix packages and their dependencies.
- A canvas sync must not return the toast secondary line to `#64748B`.
- A component that covers the page uses `--scrim` rather than a color of its own.
- Mobile touch targets of 44px are still owed for tabs and for the smaller buttons.
- While a dialog or sheet is open, Radix keeps focus inside it and hides the rest of the page from screen readers. A toast can then be clicked, but a keyboard cannot reach its buttons and a screen reader does not list them. This is still owed.
- Tailwind's default palette stays enabled. The color scan in `packages/ui/src/tokens.spec.ts` is what rejects it.
