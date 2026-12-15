# Default categories in the reader's language

- Status: approved
- Opened: 2026-12-15, by the b-flow run `default-category-language`.
- Decision: [ADR-097](../decisions/ADR-097-default-category-language.md). It reverses, for the names it lists, the choice recorded in [multi-language](multi-language.md) that system names are written in the sign-up language and not translated when shown.

## Goal

An account that switches to English reads the default categories in English, and one that switches back reads them in Vietnamese, whatever language the workspace was created in. A category the user typed shows as typed.

## Requirements

- `categories.default_key` is a nullable column holding one key of `DEFAULT_CATEGORY_NAMES`. It is set when a workspace's default categories are created, and by a backfill for rows that already exist. At most one row of a workspace holds a key.
- The API names a keyed row in the language of the account that reads it (`users.language`), and a row with no key by its stored name. Every route that returns category names does this: the category list, the overview insights (breakdown names, the upcoming fallback, the suggestion `categoryName`), and the budget view. The wire shapes do not change, and the key is never returned.
- Creating a category answers 409 `CONFLICT` when its name equals, ignoring case and Unicode composition, either language name of a default category of the same kind.
- After a signed-in account changes its language, the web refetches its server data, so that names change without a reload.
- The backfill sets a key only on a row that was created with its workspace, holds the Vietnamese or the English name of a default of its kind, and, for Coffee, sits under the Food row of its workspace. It never changes a stored name.
- The budget keeps finding a default category by its name in either language.
- A Vietnamese account reading a workspace created in Vietnamese gets the same text and order as before.

## Acceptance criteria

- AC-1: an English account reads a Vietnamese workspace and gets the default categories in English; Coffee keeps its parent.
- AC-2: a Vietnamese account reads a Vietnamese workspace and gets names and order as before; no existing Vietnamese assertion is edited.
- AC-3: a category a user created keeps its name for readers of both languages.
- AC-4: creating a category named like either language name of a default of the same kind answers 409; a name that differs only by kind answers 201.
- AC-5: the backfill keys the default rows created with their workspace, leaves a user row with a look-alike name null, and changes no stored name.
- AC-6: an English account reads the overview insights and the budget view of a Vietnamese workspace and sees English default names.
- AC-7: switching the language in Settings changes category names on screen without a reload.
- AC-8: the budget's default mapping is as before in either language.
- AC-9: this spec and ADR-097 record the reversal and the later run named below.

## Out of scope

- Renaming or deleting a category: no route exists for either.
- A look-alike category a user already made: it shows as stored. Only a new one is refused.
- Names frozen in closed-period budget snapshots, the names in the AI prompt, and the background jobs, which keep stored names.
- Transaction titles, including the leftover transfer and the installment fee titles.

## Later runs

The note [default-names-remaining-runs](default-names-remaining-runs.md) holds what the user decided for them.

| Run | Covers |
| --- | --- |
| `workspace-rename-delete` | Rename and soft delete of a workspace (its ADR, ADR-098, is written by that run). |
| `system-names` | The cash wallet, the personal workspace, and the emergency fund shown in the reader's language by the same rule; a rename of the first two clears the key. The leftover transfer and installment fee titles stay as stored. |
