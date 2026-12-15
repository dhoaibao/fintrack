# ADR-085: A merchant rule keeps the title the user saved

- Status: Accepted; [ADR-096](ADR-096-quick-add-model-only.md) removes merchant rules.
- Date: 2026-12-09
- Supersedes: in [the phase 2 spec](../specs/phase-2-ai-quick-add.md), section 3, that the merchant of an item is always its left-over words, and section 7, that a rule holds only the words, the category, and the wallet

## Context

A merchant rule matches the left-over words of an item, and an item it makes certain never goes to a provider. The rule engine gave such an item the typed words as its title. "bun rieu 35k" was certain with the title "bun rieu", where a provider would have written "Bún riêu", and nothing in the rule engine can add the diacritics. On 2026-12-09 the user chose to keep the title that was saved with the rule.

## Decision

- `merchant_rules` gains a nullable `title`, added by migration 0025. No row is rewritten and no title is derived from past parses: a rule learned before it has a null title until it is learned again.
- When a rule has a non-blank title of at most 100 characters, the rule engine gives it as the `merchant` of every item the rule matches. Otherwise the merchant is the left-over words, as before. The `pattern` of the item stays the typed words.
- A save with learning on writes the title of the saved item whenever it writes a rule, because the category or the wallet changed. The latest save replaces the title, a null one included.
- A save, or a confirm of an item left waiting, with learning on that changes only the title of an item whose words already have a rule sets that rule's title. It creates no rule and no example, and the item still counts as right on the first try. With learning off, nothing is written.
- `GET /workspaces/:workspaceId/merchant-rules` returns each rule's `title`, so that the preview of the command palette, which runs the same rule engine, gives the title the server gives.
- A certain item is still never sent to a provider, and nothing new is sent to one.

### Rejected

- **Folding diacritics when matching words:** it changes the matching rule of section 3 and can merge different Vietnamese words ("ca", "cá", "cà").
- **Sending a certain item to a provider only to add diacritics:** it gives up that a certain item stays on the server, and the answer is not certain to be right.
- **Creating a rule on a change of the title alone:** it would make a category that nobody reviewed certain.
- **Filling the titles of existing rules from `ai_parses`:** a JSON migration over every parse, too risky for the gain.

## Consequences

- The title of a titled rule shows in the transaction of every item the rule matches, so a title the user changes once is kept for the next item with the same words.
- Rules learned before the migration keep the typed words until the user saves such an item with a title of their own.
- The merchant rules response gains a field. The web app reads it with the same schema, so the web and the API must be deployed together.
