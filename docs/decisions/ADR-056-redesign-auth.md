# ADR-056: Redesign of sign-in, sign-up, and verification

- Status: Accepted
- Date: 2026-12-03
- Supersedes: the layout of the three auth screens as they were first built. Their requests, checks, redirects, and error messages stand.

## Context

Part 12 of the [redesign](../specs/ui-redesign.md) rebuilds `/sign-in`, `/sign-up` with its check-inbox state, and `/verify-email`. These screens stand outside the shell. This run is one of the automatic runs of the [record](../specs/ui-redesign-runs.md): each choice below is the one the plan recommended, or follows from it.

## Decision

### The frame

- From 1024px the drawn panel stands beside a 560px form column. Below it, the column of the phone board, up to 400px wide; a panel from 768px would be 176px wide.
- The panel takes the colors of the phone's header band. Its two circles have values that no token held, so `band-glow` and `band-glow-soft` join `theme.css`, the same in both themes.
- The year of the copyright line is the device's.
- The layout applies the theme, as the shell does. While the choice of a theme is closed it sets nothing ([ADR-043](ADR-043-ui-redesign-foundations.md)).

### Drawn and not built

- The panel's card "Nhập nhanh": its sentence and amounts are sample data.
- "Ghi nhớ đăng nhập", by the user's answer in the first run.
- "Quên mật khẩu?" and the boards of the forgot and new password screens: part 13, which builds those screens. No route is added. (Superseded by [ADR-063](ADR-063-redesign-password-reset.md).)
- The eye in a password field: only controls that filter or show loaded data are built. Its name would also match the label "Mật khẩu" that the browser tests fill.
- "Nên có chữ hoa và số." under a password: the product asks only for 8 characters, which the placeholder says.

### Departures from the boards

- The sign-up button stays "Đăng ký"; the title is "Tạo tài khoản", as drawn.
- A failed sign-in or sign-up shows the product's message as the one line of the callout, not the board's title and line, which would rewrite it.
- The resend in the callout of sign-in is "Gửi lại email xác thực", as on the other boards.
- The title of the error callout of `/verify-email` is the message of the link's error code; the board's "Liên kết đã hết hạn" fits only one code.
- Fields are 44px high below 768px, where the boards draw 40px, as every control of a phone has a touch area of at least 44px.

### Words that change

The title and line of the panel, "Đã gửi tới {email}", "Xác thực thành công" and its line, and "Nhập email để nhận liên kết mới." under the error.

## Consequences

- The wait for the session in front of the shell has no board and keeps its look until the cleanup run.
- A resend that goes through stays a toast, in the look of the toast layer until the cleanup run.
