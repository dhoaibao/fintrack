# ADR-080: Email as a letter, with the figures in rows

- Status: Accepted; its letter is superseded by [ADR-081](ADR-081-email-receipt-layout.md), the receipt
- Date: 2026-12-08
- Supersedes: in [ADR-079](ADR-079-email-logo-and-header.md), the layout: the centered header with the 40px icon, the 3px top bar, the centered card with its full-width button, and the centered footer. In [ADR-070](ADR-070-email-templates.md), the notice on the warning ground. The hosted app icon of ADR-079 stays, at 32px, and so do the tokens, the links from the worker, and the subjects of ADR-070.

## Context

On 2026-12-08 the user found the centered layout of ADR-079 still not professional. They compared two mockups and chose a letter: left-aligned, a label over a large heading, a greeting and a sign-off, the figures of a notification in rows, and a button sized to its text, as the transactional email of established products reads. At approval they kept every addition of the mockup.

## Decision

### The letter

- `email-layout.ts` renders, left-aligned: the app icon at 32px beside "FinTrack" at 16/23 700 with tracking -0.02em, 12px apart, as the sidebar shows them; then a `surface` card with a `border` stroke, `radius-card`, and 32px padding; then the footer.
- The card reads from the top: the kind of email in `text-overline` (11/14 600, 0.06em, uppercase) in `primary`; the heading at 24/30 700 with tracking -0.025em, the row of a page title; "Xin chào,"; the text at 14/21 in `text-2`; the figures; a `primary` button of 44px sized to its label; an optional note at 13/19 in `text-muted`; "Trân trọng," over "Đội ngũ FinTrack" in 700 `text`; and under a `border` rule, the link in plain sight at 12/17.
- The kinds are "Xác thực tài khoản", "Bảo mật tài khoản" (password reset), "Ngân sách" (jar alert), and "Nhắc hạn trả nợ" (debt reminder).
- Under the card: the reason the email arrived and, on a notification with an origin, the link "Quản lý thông báo" to `{origin}/settings/notifications`; then "© {year} FinTrack", the year in Vietnam. Both at 12/17, the row of the copyright line of the auth panel.
- Nothing is centered but the column of the page. Steps are 4, 8, 12, 16, 24, and 32px, the spacing steps of `docs/DESIGN.md`.
- The text part says the same: the heading, the greeting, the text, each figure as "Label: value", the button's link, the note, the sign-off, the reason, and the settings link, each link alone on its line.

### The figures

- Rows replace the notice on the warning ground: a label at 13/19 in `text-muted` at the left, its value at 14/20 at the right, 600 `text-2`, or 700 `text` for the figure the email is about, 12px above and below, between `border` rules.
- **Jar alert:** a 6px bar of the share used on the `surface-3` track, in `warning`, or `danger` once the amount spent reaches the limit; then Đã chi (the figure), Hạn mức, Còn lại or, past the limit, Vượt, and Kỳ "dd/mm–dd/mm". The bar is made of table cells so that Outlook draws it, and has square ends, as no radius token fits a 6px bar.
- **Debt reminder:** Khoản nợ "{name} · {kind}", with the kind names of the debt form; Hạn trả "dd/mm/yyyy"; and the amount (the figure), named "Cần trả" for a card or a Trả sau and "Trả tối thiểu" for a loan. The sentence of ADR-038 that says what the kind asks for now opens the text.
- The tokens that email copies gain `surface-3`, `warning`, and `danger`, and lose `warning-soft`, `warning-border`, and `radius-notice`.

## Consequences

- The verification text no longer opens with "Xin chào", which the layout now says.
- A change of the kind names in the debt form must change `notification-email.ts`, which copies them, as the API cannot import the web.
- A change of the web route `/settings/notifications` must change `notification-email.ts`.
- The tests check the HTML, not how a real mail client draws it.
