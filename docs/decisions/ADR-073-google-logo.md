# ADR-073: The Google logo on the Google sign-in button

Status: accepted

## Context

[ADR-072](ADR-072-google-oauth.md) added the action "Tiếp tục với Google" to the sign-in and sign-up screens. Google's [branding guidelines for Sign in with Google](https://developers.google.com/identity/branding-guidelines) (read on 2026-12-06) ask that a custom button carry Google's "G" in its standard four colors. The G must not be recolored, drawn in one color, or replaced by another icon. The guidelines recommend the phrases "Sign in with Google", "Sign up with Google", and "Continue with Google", and allow the text to be translated.

[`docs/DESIGN.md`](../DESIGN.md) allows only lucide-react icons and token colors, with the app icon and email as the two color exceptions. Lucide has no Google logo.

## Decision

- Draw Google's G as inline SVG in its own file, `apps/web/src/auth/google-logo.tsx`, with the shapes and fills of the markup that Google publishes. It is a third exception to the token-color rule and to the lucide-only rule. It adds no image file and no dependency, and it is used nowhere else.
- `packages/ui/src/tokens.spec.ts` leaves that one file out of its check for hex colors. Every other source of the UI and the web app is still checked.
- Show it at 16px, the button icon size of DESIGN.md, before the text. It is decorative (`aria-hidden`), and the button keeps its accessible name. While the sign-in starts, the spinner of the button takes its place, so the button never shows two icons.
- Keep the button in the product's secondary style, with the surface, border, and text tokens of both themes, and keep the Vietnamese text.

## Consequences

The G keeps the same colors in Light and Dark. The button differs from Google's guide in three ways: its fill is the product's `surface` and not one of Google's three button fills, its font is the product's and not Google Sans, and its G is 16px where Google's own sample uses 20px. If Google's app verification asks for stricter compliance, change the button to one of Google's three themes in a new ADR.
