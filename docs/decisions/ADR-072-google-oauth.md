# ADR-072: Google sign-in and account linking

Status: accepted

## Context

FinTrack requires mailbox verification for password accounts. Google sign-in must not give someone access to an existing workspace solely because an address appears in a Google profile. Google can be authoritative for Gmail and Workspace addresses, but a Google account with a third-party mailbox may not establish ongoing control of that mailbox.

## Decision

- Use Better Auth's Google authorization-code flow only. Require a verified Google email with either a Gmail address or a Google Workspace hosted-domain claim. Reject other Google profiles before user or account writes.
- Use the Google subject as the stable identity. Allow implicit linking by matching email only if the local email is verified as well. Disable Better Auth's manual linking and unlinking routes (`/link-social`, `/unlink-account`), and do not allow direct ID-token linking, designate Google as a trusted linking provider, or update the FinTrack profile from Google.
- Enforce uniqueness of the Google subject in the account table. Do not retain Google access, refresh, or ID tokens; FinTrack does not call Google APIs on the user's behalf.
- Enable Google only with paired API runtime credentials. Both public forms read a capability flag rather than a build-time setting. The callback does not require any relaxation of origin checks.

## Consequences

Google and password sign-in can share an existing verified account and workspace. New eligible Google users use the normal workspace creation path. Third-party Google email users continue to use the password flow. Disabling Google removes that sign-in method without deleting any accounts or financial data; users who rely on Google need another way to restore access.
