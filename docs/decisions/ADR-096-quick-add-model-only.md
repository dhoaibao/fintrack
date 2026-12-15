# ADR-096: Only an AI provider reads quick add

- Status: Accepted
- Date: 2026-12-15
- Supersedes: for what is named here, sections 2 to 5 and 7 of [the phase 2 spec](../specs/phase-2-ai-quick-add.md) (the rule engine, what may be sent, the command palette preview, and merchant rules), [ADR-017](ADR-017-quick-add-screen-deviations.md) and [ADR-018](ADR-018-command-palette.md) (the rules' result line and the palette preview), [ADR-021](ADR-021-ai-parse-chain.md) (the rules as the first and last reader), [ADR-023](ADR-023-quick-add-ai-states.md) (the fallback state and the notices), [ADR-024](ADR-024-ai-monthly-figures.md) (parses read by the rules), [ADR-026](ADR-026-provider-empty-wallet.md) (the wallet of an empty answer), [ADR-054](ADR-054-redesign-ai.md) (the rules in the chain and in its line), [ADR-085](ADR-085-merchant-rule-title.md) (all of it), and [ADR-091](ADR-091-english-quick-add.md) (what the rules read)

## Context

Quick add read each item with a built-in rule engine first. It sent only the items that the rules were not certain of to the user's providers, and used the rules' result when no provider answered. On 2026-12-15 the user chose to remove the rules, because what they read was not accurate enough, and to have quick add use only the model. The user also chose what follows below.

## Decision

### Reading

- Every item that `splitQuickInput` gives goes to the chain of providers in one request. Nothing is decided on FinTrack's own reading. `splitQuickInput` still splits the sentence and holds the limit of 20 items.
- With no master key, no enabled profile, or no result from any of them, the parse answers 409 `AI_NO_RESULT` and no `ai_parses` row is written.
- A wallet that the provider leaves empty, or names outside the list, becomes the first active wallet of the workspace ([ADR-065](ADR-065-redesign-wallets.md)). The server no longer reads a wallet's name from the text.
- The rule engine is deleted from `packages/shared`. The amount parsers stay, for the amount fields.

### Learning

- Merchant rules are neither read nor written, and `GET /workspaces/:workspaceId/merchant-rules` is removed. The `merchant_rules` table and its rows stay: no migration drops them.
- "Ghi nhớ cách tôi sửa" stays. A corrected item becomes a correction example, and the 10 newest go with a parse, as before.

### Screens

- S02 shows the error of a parse without a result, with "Thử lại". The sentence stays in its field, and the items of an earlier parse stay. The message points to the provider screen and to adding the transaction by hand.
- The command palette has no preview and saves nothing. Text with a digit, within the limits, shows the row "Nhập AI"; ↵ opens S02, which parses it.
- No screen names built-in rules. The chain of S07 ends with the last profile.

## Consequences

- Quick add does not work without a provider. A user with none is offered to add one.
- **Every item's text now goes to the user's provider.** Before, an item that the rules were certain of never left the server.
- The monthly figures count no parse that got no result, so "Dự phòng được dùng N lần" no longer counts a parse in which every provider failed. The last call of each profile is still kept.
- A rule that was learned fills nothing any more. What it knew comes back only through later corrections, and only the 10 newest are sent.
- A record from before this change still holds the `pattern` of each item; it is read and the field is dropped.
- A browser tab that was open across the deploy asks for the removed route and gets 404. Its palette then saves nothing by itself.

## Alternatives considered

- **Showing items with empty fields when no provider answers:** the user chose an error with a retry.
- **Sending the learned merchant rules to the model as hints:** more data to the provider, for what the examples already carry.
- **Calling the model from the palette:** more to build for a second place that shows results.
- **Keeping the rule engine as a fake for tests:** it would keep the code that the user asked to remove.
- **Recording a parse without a result:** a record that can never be saved, and other figures.
