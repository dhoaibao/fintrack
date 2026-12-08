# ADR-079: The app icon in email, and a branded layout

- Status: Accepted; its layout is superseded by [ADR-080](ADR-080-email-letter-layout.md), the hosted icon stands
- Date: 2026-12-08
- Supersedes: in [ADR-070](ADR-070-email-templates.md), "no image" and the `primary` tile with "F" beside the name, and the arrangement of the one layout: the name at the left, a card of 20px padding, a button sized to its label, and only the reason under the card. The tokens, the links from the worker, the text part, the subjects, and the wording of ADR-070 stand.

## Context

ADR-070 gave the three emails (address verification, password reset, and notification) one layout. To stay free of images, which a client may block, it put a `primary` tile with "F" in place of the app icon. On 2026-12-08 the user found the email still not professional and asked for a redesign that uses the project's logo. They chose the app icon as a hosted image and a branded layout with the logo centered above the card.

## Decision

### The logo

- The header shows the app icon at 40px beside "FinTrack" at 20/29 700 with tracking -0.02em, 12px apart and centered, as the auth panel shows them ([DESIGN.md S09](../DESIGN.md#s09-sign-in-sign-up-and-email-verification)).
- The icon is an image of `{origin}/icon-192.png`, the PNG export that the web already serves from `apps/web/public`. The origin is `BETTER_AUTH_URL`: the API passes it to the verification and reset emails, and the worker to a notification ([ADR-070](ADR-070-email-templates.md#links-from-the-worker)). It is the only image and the only resource the email loads.
- Its `alt` is empty, because the name beside it already says it, so a client that blocks images shows the name once.
- Without an origin, which happens only for a notification when the worker has no good `BETTER_AUTH_URL`, the header is the name alone and the email has no image.
- Not a CID attachment or a data URI: the first adds an attachment to every email and handling to the sender, and Gmail drops the second. Inline SVG is dropped by Gmail too.

### The layout

- The card has a 3px `primary` bar along its top, like the bar of the current sidebar entry, made as a thicker top border so that it needs no font size outside the type rows. Its padding is 32px, a spacing step of `docs/DESIGN.md`, and its content is centered.
- The notice keeps the warning ground. The button spans the card and is 44px tall. A note under the button is 12/16 `text-muted`. The link in plain sight stands under a `border` line, 24px below the button, and only the link itself breaks inside a word.
- Under the card, centered: the reason the email arrived, then "© {year} FinTrack", the year of the sending time in Vietnam. The text part has no such line.
- Steps between parts are 24px (between regions), 12px (logo and name, heading and text), and 8px (reason and copyright), from the spacing steps of `docs/DESIGN.md`.

## Consequences

- A client that blocks remote images (Outlook desktop by default) shows the name without the icon until the reader allows images.
- On a development machine and in the browser tests, `BETTER_AUTH_URL` is the API (port 3000, or 3100 in the browser tests), which does not serve the icon, so the image is broken there, as the notification button is ([ADR-070](ADR-070-email-templates.md#links-from-the-worker)).
- Renaming or removing `apps/web/public/icon-192.png` breaks the logo in email; `email-layout.ts` names the path.
- The tests check the HTML, not how a real mail client draws it.
