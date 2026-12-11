# ADR-093: An English million takes at most two decimals

- Status: Accepted
- Date: 2026-12-11
- Supersedes: for what is named here, [ADR-091](ADR-091-english-quick-add.md) and [ADR-092](ADR-092-english-money-in-forms.md) (`1,500 million` reads as 1.500.000)

## Context

Before `m`, `mil`, or `million`, a comma was a decimal mark whatever followed it, so `1,500m` was 1.500.000. Whoever groups thousands with commas means 1.5 billion by it. Since [ADR-092](ADR-092-english-money-in-forms.md) every money field would have stored the smaller amount without a word.

## Decision

- Before `m`, `mil`, or `million`, a comma, like a dot, takes at most two digits. With more, the text is no amount: a field says it cannot read it, and the rule engine of quick add fills none in. Where an AI provider is set up, the provider reads such an item its own way.
- `2,5m`, `2,25m`, and `150,000` read as before, and so do the Vietnamese units: `1,500tr` is 1.500.000.

## Rejected

- Reading the comma as a thousands group before a unit: `1,500m` would be 1.500.000.000 by a guess, and a Vietnamese reader writes a decimal comma.

## Consequences

- Three decimals of a million cannot be written in English: 1.125.000 is typed as `1,125tr`, `1125k`, or `1,125,000`.
- Before `k`, a comma stays a decimal mark with up to three digits, so `1,125k` is 1.125.
