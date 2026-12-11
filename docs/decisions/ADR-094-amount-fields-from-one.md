# ADR-094: An amount field takes any amount from 1 đồng

- Status: Accepted
- Date: 2026-12-11
- Supersedes: for what is named here, [ADR-006](ADR-006-design-system-foundation.md) (a bare number below 1000 is an error in `MoneyInput`) and [ADR-092](ADR-092-english-money-in-forms.md) (the money fields read with `parseQuickMoney`)

## Context

A bare number below 1000 was no amount anywhere, as it is likely to be missing its unit. The API and the database accept any amount from 1, so a field refused what could be stored. The user decided that the smallest amount to type is 1 đồng.

## Decision

- Every amount field reads with `parseMoneyField`: what `parseQuickMoney` reads, and also a bare `1` to `999`, with or without `đ` or `₫`. This is `MoneyInput`, the plain amount fields of the goal and debt forms, the amount filter, and the amount field of a quick add card.
- A quick add sentence reads as before: `cf 20` has no amount.
- `0` is an amount only where a field allows nothing, as before. `007` and `1,5` are not amounts.

## Rejected

- Changing the sentence too: in `mua 2 áo 150k`, `2` would be a second amount, and the item would have none.

## Consequences

- `35` typed for 35 nghìn is now saved as 35 ₫ without an error. The field shows it with `₫`.
- While `1.000` is erased digit by digit, `100`, `10`, and `1` are amounts on the way.
