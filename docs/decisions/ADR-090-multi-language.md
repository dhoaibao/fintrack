# ADR-090: Vietnamese and English from typed dictionaries

- Status: Accepted
- Date: 2026-12-11
- Supersedes: in [the project rules](../../AGENTS.md#project-rules), that the UI is in Vietnamese only

## Context

FinTrack's text was Vietnamese, written in `copy.ts` files and inline. The user asked for English beside it, in the web app, the emails, and the admin app. The [multi-language record](../specs/multi-language.md) holds the scope and the terms.

## Decision

### Dictionaries

- The text of a screen is one object with a `vi` half and an `en` half. TypeScript holds `en` to the shape of `vi`, so a missing English string fails the type check.
- `Language` and `languageSchema` are in `packages/shared`, for the web, the admin app, and the API alike. The React context and `defineCopy` are in `packages/ui`.
- A sentence with a value or a plural is a function in the dictionary.
- No translation library is added.

### The account language

- It is `users.language`, `vi` or `en`, default `vi`, declared to Better Auth as the user field `language`.
- Sign-up records it: in the request body for email, and in the OAuth state for Google. The default workspace is made by the sign-up hook, so the language has to be there when the user is.
- The web reads it from the session and changes it with Better Auth's `update-user`.
- The answer to a sign-up with a used address carries the field too, so that its keys stay those of a new account ([ADR-089](ADR-089-admin-access.md)).

### Until the program ends

`FEATURES.languageChoice` is `false`. No choice is shown and the web is Vietnamese, whatever an account holds. The last run opens it.

Opened on 2026-12-11: the flag is `true` in the web app and in the admin app, which has one of its own.

## Rejected

- i18next with react-i18next: text behind string keys, type safety only through added declarations, and new dependencies in three apps.
- Lingui: a compiler plugin in each toolchain, and catalogs to keep in step.
- Paraglide: a compile step that writes files, in Vite and in Nest.
- Our own route that writes the language: sign-up could not carry it before the default names are made.
- A preferences table: the same, and one more read wherever the language is needed.
- Showing the choice now, with Vietnamese for the screens not yet translated: a mixed-language app.

## Consequences

- A change to the text of a screen changes both halves.
- A third language means a change to code, not a file for a translator.
- Better Auth's `update-user` route writes the field. Nest guards do not cover it, and its errors are not in the [ADR-008](ADR-008-api-error-contract.md) shape.
