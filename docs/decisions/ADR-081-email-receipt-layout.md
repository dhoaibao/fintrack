# ADR-081: Email as a receipt

- Status: Accepted
- Date: 2026-12-08
- Supersedes: in [ADR-080](ADR-080-email-letter-layout.md), the letter: the logo above the card, the label over the heading, the greeting, the sign-off, and the plain rows of the figures. The hosted app icon of [ADR-079](ADR-079-email-logo-and-header.md), the bar of a jar, the button sized to its text, the footer with its settings link, the tokens and links of [ADR-070](ADR-070-email-templates.md), and the subjects stand.

## Context

On 2026-12-08 the user asked for email that reads more like an invoice or a finance document. They compared two mockups, a receipt and a bank statement, and chose the receipt. At approval they kept every fact the mockup added: a badge on the amount, the time of sending, and the account rows of the account emails.

## Decision

### The receipt

- `email-layout.ts` renders a `surface` card with a `border` stroke and `radius-card`. Its header row, 20px above and below and 32px at the sides over a `border` rule, holds the 32px app icon and "FinTrack" (16/23 700, -0.02em) at the left, and at the right the kind of email in `text-overline` `text-muted` over the time of sending, "HH:mm, dd/mm/yyyy" in Vietnam, at 12/17 with tabular figures.
- The body, 32px padding, reads: the amount block when there is one; the heading; the text at 14/21 `text-2`; the figures box; the `primary` button of 44px sized to its label; and the link in plain sight at 12/17.
- **The amount block** of a notification: its label at 13/19 `text-muted`; the amount at 30/44 700 with tracking -0.03em and tabular figures, the row of the amount of the transaction detail; the ₫ at 18/26 700 in `text-muted`, the listed row nearest 62% of 30px; a caption at 13/19 `text-muted` with a badge; a jar's 6px bar; then the heading at 16/23 700.
- **An account email** has no amount: its heading is 24/30 700 with tracking -0.025em.
- **The badge** follows the badge of `docs/DESIGN.md`: 20px high, padding 2 and 6, `radius-badge`, 12/16 600, in `warning` on `warning-soft` or `danger` on `danger-soft`.
- **The figures box** is `surface-2` with `radius-notice`, padding 8 and 20. A row is a label at 13/19 `text-muted`, kept on one line, and its value at 14/20 600 `text-2` with tabular figures, 12px above and below, between `border` rules. The total row follows a `border-strong` rule: its label at 14/20 700 `text`, its value at 18/26 700 `text` with tracking -0.02em.
- The text part says the same: the amount with its caption and badge, the heading, the text, the rows and the total as "Label: value", the button's link, the reason, and the settings link, each link alone on its line.

### The figures of each email

- **Debt reminder**, kind "Nhắc hạn trả nợ": "Số tiền cần trả", or "Trả tối thiểu" for a loan; caption "Hạn trả dd/mm/yyyy"; badge "Còn N ngày" or "Hạn hôm nay" in `warning`, or "Quá hạn N ngày" in `danger`, counted from the day of sending in Vietnam; rows Khoản nợ, Loại (the kind names of the debt form), Hạn trả; total "Cần trả", or "Trả tối thiểu" for a loan. The sentence of ADR-038 that says what the kind asks for is the text.
- **Jar alert**, kind "Cảnh báo ngân sách": "Đã chi trong kỳ"; caption "Hạn mức X ₫"; badge "N% hạn mức", in `danger` once the amount spent reaches the limit, else `warning`, as the bar; rows Lọ, Kỳ "dd/mm/yyyy – dd/mm/yyyy", Hạn mức, Đã chi; total "Còn lại", or "Vượt" past the limit.
- **Verification**, kind "Xác thực tài khoản": rows Tài khoản (the address the email goes to) and Thời gian yêu cầu (the time of sending).
- **Password reset**, kind "Bảo mật tài khoản": the same rows and "Hiệu lực: 30 phút, chỉ dùng được một lần", which replaces the note under the button.
- The tokens that email copies gain `surface-2`, `border-strong`, `warning-soft`, `danger-soft`, `radius-badge`, and `radius-notice`.

## Consequences

- The time of sending stands for the time of the request in the account emails, which are sent as the request arrives, and is when a delayed notification left, not when its event happened.
- The badge of a debt counts from the day of sending, so a reminder sent late says how late.
- The tests check the HTML, not how a real mail client draws it.
