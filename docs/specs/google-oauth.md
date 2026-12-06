# Google sign-in

Status: implemented

## Goal

Let users sign in to FinTrack with Google without starting the rest of [Phase 4](phase-4-public-launch.md). Email/password, email verification, and password recovery remain available.

## Requirements

- Google sign-in is optional. The API exposes only whether Google is configured. The sign-in and sign-up pages show the same Vietnamese Google action when enabled. It has a pending state, returns to the overview on success, and shows a generic error on failure.
- Require an authoritative verified Google email: Gmail, or a verified email from a Google Workspace account with a hosted-domain claim. Users with other addresses can still use email/password.
- A previously linked Google subject signs in to its original FinTrack account without changing the account email. A new subject may link to a matching account only if the existing FinTrack email is also verified. A new eligible user gets a verified account and one personal workspace.
- Use the Better Auth redirect flow, with its origin, state, and token checks intact. Do not accept a client-submitted ID token, expose a manual linking endpoint, or retain Google tokens. The database enforces one account per Google subject. See [ADR-072](../decisions/ADR-072-google-oauth.md).
- Deploy with an optional pair of API-only credentials. Missing both leaves Google off; a partial pair fails startup without printing credentials. Do not log callback query strings in the repository's reverse proxies.

## Acceptance criteria

1. **AC-1:** Missing credentials disable Google; a partial pair prevents startup; a complete pair makes the action available on both forms without exposing credentials. Email/password still works if the capability request fails.
2. **AC-2:** New approved Google identities get exactly one personal workspace. Same-email matches link only with both verifications. Denied matches leave users, links, and sessions unchanged. Returning subjects keep their original owner.
3. **AC-3:** Origin, state, and provider token checks are enforced. Alternate linking routes and duplicate subject bindings are rejected, and Google tokens are not persisted.
4. **AC-4:** Both forms show the same accessible action and pending state. OAuth initiation and callback failures display a generic local error. Email/password and recovery remain available.
5. **AC-5:** The local and production runbooks describe OAuth settings, exact callback URLs, credential handling, restart, and the effect of disabling Google on Google-only users.
6. **AC-6:** Production smoke checks prove disabled and throwaway configured operation and callback proxy routing without calling Google. Neither repository proxy logs OAuth callback query strings.

## Out of scope

Other providers, manual linking or unlinking, extra Google scopes, dependency upgrades, the rest of Phase 4, and live Google credential or deployment changes.
