# ADR-097: Default names follow the reader's language

- Status: Accepted
- Date: 2026-12-15
- Supersedes: for the names listed below, the requirement of [the multi-language spec](../specs/multi-language.md) that names the system creates are written in the sign-up language and existing data is not renamed, and the choice of run 1 "In the language chosen at sign-up" over "Translate when shown"

## Context

[ADR-090](ADR-090-multi-language.md) added English. The default categories are written once, in the sign-up language, so an account that switches to English still reads "Ăn uống". The user chose to reverse the earlier decision and show them in the reader's language. The user also chose a key column over a translation table, and the language of each reader over that of the workspace owner.

## Decision

- `categories.default_key` is a nullable `text` column, checked against the keys of `DEFAULT_CATEGORY_NAMES` and unique per workspace. `createDefaultCategories` sets it. A custom migration sets it on rows that exist, by name in either language, by kind, by `created_at` equal to the workspace's, and, for Coffee, by its parent being the Food row.
- `CategoryService.listOrdered` takes the reader's language. A keyed row is named from `DEFAULT_CATEGORY_NAMES[key][language]`, any other row by its stored name. The three controllers that lead to it read the session, and the services read `languageOf`, as the wallet service does. Without a language it returns stored names, so jobs and writes are unchanged. The list keeps its order unless a name changed, and is then sorted by the shown name.
- `CategoryService.create` also refuses a name equal to either language name of a keyed row of that kind (409).
- The web invalidates its queries after a signed-in language switch.
- No wire schema changes, and the key is not returned.
- The same rule is meant for the cash wallet, the personal workspace, and the emergency fund in the later run `system-names`, which extends this ADR; the leftover transfer and installment fee titles stay as stored, because they are ledger text the user can edit.

## Consequences

- A member of a shared workspace reads default names in their own language.
- A row the system made but whose name was typed over in another way is not detected; only the backfill's rule and new rows set a key.
- A look-alike category a user made before this change shows as stored, so an English reader can see two "Salary" next to each other. Only a new one is refused.
- Names inside closed-period budget snapshots stay as they were frozen, so one budget screen can mix languages.
- Another device's language change reaches a cached screen only after its stale time or a reload.
- A future rename route must clear `default_key`.

## Alternatives considered

- **A translation table:** copies the typed dictionary into the data, adds a join to every read, and makes a third language a data migration, for the same result as a key.
- **The key on the wire, translated by the web:** changes `categorySchema` and about ten web sites, and the names the server builds would need keys too.
- **Matching names when shown:** would also translate a name the user typed that equals a default.
- **The language of the workspace owner:** one view for all, but a member could read a language that is not theirs.
