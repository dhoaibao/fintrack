# ADR-058: The issues that the redesign runs deferred

- Status: Accepted
- Date: 2026-12-03
- Supersedes: the line of a rule in [ADR-050](ADR-050-redesign-recurring.md); what a failed read of the overview does to the four figure cards of [ADR-048](ADR-048-redesign-overview.md); the wallet that the segment of [ADR-052](ADR-052-redesign-goals.md) keeps across a turn.

## Context

The runs of the [redesign](../specs/ui-redesign.md) left issues for later. This is run 12 of the [record](../specs/ui-redesign-runs.md), and [what is left of the redesign](../specs/ui-redesign-remaining-runs.md#run-12-deferred-issues) says what became of each. The user answered the choices that change an earlier decision; the others are the ones the plan recommended.

## Decision

### Changes to earlier decisions

- **A failed read of the overview** leaves the four figure cards in place. "Ngân sách còn lại" and "Nợ còn lại" keep showing from their own reads. "Thu" and "Chi" keep their labels and show the error of the overview with "Thử lại".
- **A rule with a title** says its category again: its line reads schedule, category, wallet. A rule without a title is named by its category, so its line stays schedule and wallet.
- **A turn of the goal segment** shows the default wallet of that direction. The typed amount still stays, and so does the rule on what one side was refused.

### How the screens behave

- The overview places its loading placeholders in the loaded order at both widths, also while the workspace is read. On a phone the total has its placeholder in the band, on `band-fill`.
- Every floating layer keeps 8px from the edge of the window.
- Below 1024px "Thêm giao dịch" in the header of `/transactions` opens quick add when held, as on the other screens. From 1024px it stays a plain button.
- The debt plan saves a typed 0 with no error, through a new `allowZero` of the money field. A month that cannot be counted reads "Chưa tính được" alone, without "Hết nợ" before it.
- A budget limit moves no money, so its field takes no sign.
- A segmented control that stops being controlled keeps the segment it showed. A filter that its caller clears empties amount text that gave no number: the fields take another range object as a replacement.
- The alert of the sign-in notice holds the message alone. The button to resend stands under it, with the same look.
- The line under the title of a bottom sheet with a drawn head describes the dialog, so quick add on a phone has a description again.
- The notification list keeps the look of the overlay that it opened in when the window crosses 768px.
- The shell reads a path with and without a trailing slash as the same page.

### Touch areas

- A goal card gives its switch a touch area of 44px below 1024px.
- The arrows of the month stepper lay their touch area over the month beside them.
- "Xóa tất cả" of the applied filters stands 2px further on a phone, off the area of the button before it.
- The close button of a bottom sheet stays 36px ([ADR-045](ADR-045-redesign-pickers.md#touch-areas-on-a-phone)).

### Code

- The overlay of a form, its category and wallet options, and one notice style live in `apps/web/src/shell/form-overlay.tsx`.
- One `NARROW_QUERY`, read through `useMediaQuery`, replaces the hook that stood in the transactions module.

## Consequences

- The line under a titled rule is longer and can wrap on a phone.
- A wallet picked in the contribution form is lost when the segment turns.
- The theme test still finds the CSS blocks by their exact text.
