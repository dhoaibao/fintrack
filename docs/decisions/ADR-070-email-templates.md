# ADR-070: The look of email, and links from the worker

- Status: Accepted
- Date: 2026-12-04
- Supersedes: —

## Context

The three emails (address verification, password reset, and notification) were bare paragraphs, and a notification named a page of the app without linking to it. No spec covered how email looks. The user asked for email that looks professional and matches the web, and approved this change on 2026-12-04.

## Decision

### One layout

- `apps/api/src/notification/email-layout.ts` renders all three: the name, a card with a heading, an optional notice on the warning ground for the figures of a notification, a text, a button, an optional line under it, the link in plain sight, and under the card why the email arrived.
- It uses tables and inline styles, because mail clients support little else. It has no image, web font, stylesheet, script, or remote resource. The text part says the same, with each link alone on its line.
- In place of the app icon, which a client may block as an image, a 32px `primary` tile with "F" and `radius-control` stands beside the name. It is not the icon, and is used only in email.
- Email is Light only. It declares so, but some clients change colors anyway.
- The subjects are unchanged. The wording inside was rewritten.
- The column is at most 600px wide, the usual width of email, which `docs/DESIGN.md` has no value for. The font is the `font-sans` stack, so a client without Inter shows its own. Type sizes are rows of `docs/DESIGN.md`: 18/26 heading, 16/23 name, 14/21 text, 14/20 button, 12/16 notes. The button is 44px tall.

### The tokens

- Mail clients read no CSS variables, so `email-theme.ts` copies the Light values that email uses, under their token names. `packages/ui/src/theme.css` wins for them. Beside the app icon, this is the second place that holds token values.
- `email-theme.spec.ts` fails, naming the token, when a copy differs, and `turbo.json` names `theme.css` as an input of the API's tests, so a change of that file alone runs them again.

### Links from the worker

- The worker reads `BETTER_AUTH_URL` as the origin of the app. It is optional there ([ADR-009](ADR-009-transactional-email-brevo.md)): without a good value the email is sent with no link, and names the page in words. `infra/docker-compose.yml` gives the worker the variable, and requires it.
- A jar alert opens `{origin}/budget`, and a debt reminder `{origin}/debts/{debtId}`, as the list in the app does. The path names no workspace: the web opens the one it is on.
- On a development machine `BETTER_AUTH_URL` is the API on port 3000, not the web on 5173, so the button of a notification answers 404 there. The browser tests are alike. This is accepted rather than adding a second variable. Verification and reset links work, because the API serves them.

## Consequences

- A change in `theme.css` of a value that email copies must be made in `email-theme.ts` too.
- A change of the web routes `/budget` or `/debts/{debtId}` must change `notification-email.ts`.
- The tests check the HTML, not how a real mail client draws it.
