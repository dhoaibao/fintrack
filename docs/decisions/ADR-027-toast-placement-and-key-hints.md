# ADR-027: Where toasts go over a dialog, and how shortcuts are written

- Status: Accepted
- Date: 2026-11-29
- Supersedes: [ADR-007](ADR-007-overlay-components.md) (that toasts are always at the bottom; the rest stands), [ADR-018](ADR-018-command-palette.md) (that the "Tìm" button shows "⌘K" on every system; the rest stands)

## Context

Both were seen on the development app on 2026-11-29.

- A toast stays above a dialog or sheet and can be used there (ADR-007). Toasts sit at the bottom, and so do the buttons of a sheet. Opened within the 8 seconds of an undo toast, "Thêm giao dịch" had "Hủy" and "Lưu giao dịch" under it.
- The canvas writes shortcuts with "⌘" (`C-Shell.dc.html:38`, `S-QuickAdd-Desktop.dc.html:33`), and so did the app on every system. On Linux and Windows that key is not there; Ctrl already worked.

On that day the user chose both rules below, and accepted the limit on a phone.

## Decision

### Toasts

- While a modal dialog or sheet is open, toasts are at the top of the screen: 16px down below the `sm` breakpoint, and 24px from it up. Their sides and width are unchanged. With none open they are where ADR-007 puts them. "Hoàn tác" and "Đóng" work in both places.
- **How the stack knows:** CSS on `body[data-scroll-locked]`. `react-remove-scroll-bar`, which the overlay of a Radix Dialog uses, sets the attribute while at least one such overlay is up. `toast.spec.tsx` fails if an upgrade drops it, and the browser test measures the place. A counter of our own was not added: the components would have to register with it, and a modal that is not ours would be missed.
- It holds for every modal layer of Radix, also one added later, such as a menu that is modal. A layer that is not modal moves nothing.

### Shortcuts as written

- A Mac, an iPhone, or an iPad shows "⌘K" and "⌘ ↵ để phân tích". Every other device shows "Ctrl K" and "Ctrl ↵ để phân tích", also one that cannot be told. The keys that work are unchanged: Cmd and Ctrl, on every device.
- **How the device is told:** `navigator.platform`. It is deprecated, but every browser fills it. `navigator.userAgentData` is missing in WebKit.

## Consequences

- **Accepted limit:** on a phone, a toast at the top covers "Quay lại" and "Sửa" of the transaction detail, which fills the screen, until it closes, is swiped away, or its "Đóng" is pressed. An error toast stays until then. Three toasts can cover the header of a sheet. In a low window, they can cover the field of the command palette.
- The page does not set `viewport-fit=cover`, so the browser keeps the toasts below the status bar. If that is added, the top place needs the safe area.
- A canvas sync keeps the shortcut words of this decision.
- What ADR-007 still owes is unchanged: with a dialog open, a keyboard and a screen reader cannot reach a toast.
