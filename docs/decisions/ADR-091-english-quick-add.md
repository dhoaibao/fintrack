# ADR-091: Quick add also reads English

- Status: Accepted; [ADR-096](ADR-096-quick-add-model-only.md) removes the rule engine; what a provider is told stands.
- Date: 2026-12-11
- Supersedes: for what is named here, sections 3 and 4 of [the phase 2 spec](../specs/phase-2-ai-quick-add.md) (the amounts, date words, and split words of the rule engine; what a provider is told), [ADR-005](ADR-005-quick-input-and-split-rules.md) (a comma-grouped number reads as nothing), and [ADR-028](ADR-028-split-only-piece.md) and [ADR-029](ADR-029-split-people-piece.md) (which parts join the item before them)

## Context

The user asked for English quick add beside the Vietnamese one ([multi-language record](../specs/multi-language.md)): both syntaxes read whatever the language; `k`, `m`, `mil`, `million`, and `tr`; a dot or a comma is a decimal mark only before a unit; a bare number takes either as a thousands separator.

## Decision

### Amounts

- `parseQuickMoney` reads what `parseVnMoney` reads, and also `2.5m`, `2 mil`, `2.5 million`, and `150,000`. Quick add alone uses it: the sentence and the amount field of an item card. Every other form keeps `parseVnMoney` (superseded by [ADR-092](ADR-092-english-money-in-forms.md)).
- `m` counts only right after its number, and no digits follow a new unit: `2 m` and `5m2` are lengths.
- The rule engine reads an item with the Vietnamese syntax first, and with the English one only where the first finds no amount at all. So `vải 2m 150k` stays 150.000.

### Words

- `today` and `yesterday` count as `hôm nay` and `hôm qua` do.
- `split N`, with N from 2 to 100, counts as `chia N`. A part that is only `split N` or `split N people` joins the item before it. `split` before no count is a word of the title.

### Language

- The question about a split is in the user's language and quotes the word that was typed.
- A provider is told the language in the system prompt, and asks in it. The Vietnamese prompt is as before. The message with the workspace's data does not change.
- The API reads the account's language; the command palette uses the language on screen.

## Vietnamese input that now reads differently

The settled rules decide these:

- An item that had no amount and holds `2m`, `2 mil`, `2 million`, or `150,000` now reads one: `vải 2m` is 2.000.000.
- `today`, `yesterday`, and `split N` are read and leave the title. A learned rule whose words held one no longer matches such an item.
- Because those words leave the item, a number with no unit that only they follow now reads (`xăng 1500 today` is 1.500, as `xăng 1500 hôm nay` already was), and `split N` takes its count out of the words of an amount (`split 4 tr` reads none).

## Rejected

- Extending `parseVnMoney`: every money field would change, and its tests keep `150,000` unread.
- One pass with every unit: `vải 2m 150k` would hold two amounts and read none.
- `2m5` as `2tr5` is read: `5m2` is an area.
- The language as a field of the message to the provider: the data sent stays the list of the phase 2 spec.

## Consequences

- In English, `1,500 million` reads as 1.500.000, because a separator before a unit is a decimal mark (superseded by [ADR-093](ADR-093-english-million-decimals.md): it reads as nothing). In `lunch 2.5m 35k`, the amount is 35.000.
- The goal and debt forms read the Vietnamese syntax only. Changed by [ADR-092](ADR-092-english-money-in-forms.md): every money field reads both.
- A stored question keeps the language of its parse.
