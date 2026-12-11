# ADR-092: Every money field also reads English amounts

- Status: Accepted
- Date: 2026-12-11
- Supersedes: for what is named here, [ADR-091](ADR-091-english-quick-add.md) (every form outside quick add keeps `parseVnMoney`) and [ADR-006](ADR-006-design-system-foundation.md) (`MoneyInput` reads with `parseVnMoney`)

## Context

[ADR-091](ADR-091-english-quick-add.md) gave the English amounts to quick add alone, so the money fields of the forms did not read `2.5m` or `150,000`. The user asked for every money field to read them, in both display languages.

## Decision

- `MoneyInput`, the plain amount fields of the goal and debt forms, and the amount filter read with `parseQuickMoney` (superseded by [ADR-094](ADR-094-amount-fields-from-one.md): `parseMoneyField`), whatever the display language.
- `parseVnMoney` is unchanged and still comes first, so text that it reads keeps its amount. The rule engine and its order do not change.
- An amount is still written back in dot groups: `2.5m` shows as `2.500.000` after the field is left.

## Rejected

- Only the goal and debt forms: the other forms share the same field and would have read differently.
- Reading English only in the English display: the same text would give an amount in quick add and an error in a form.

## Consequences

- In a Vietnamese form, `1,500` is now 1.500, where it was an error.
- `1500m` is 1.500.000.000 in a field that is about money, never metres.
- In `1,500 million`, the comma before a unit is a decimal mark, so it is 1.500.000, as in quick add (superseded by [ADR-093](ADR-093-english-million-decimals.md): it reads as nothing).
