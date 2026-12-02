# ADR-005: Quick-input parsing, money wire format, and split expenses

- Status: Accepted
- Date: 2026-11-26
- Supersedes: —

## Context

[Phase 1, section 4](../specs/phase-1-foundation.md) lists the amount formats that `parseVnMoney` reads and says `splitQuickInput` splits on commas and newlines. It leaves open what happens to a decimal comma ("lẩu 1,2tr"), which near variants are readable, and how money crosses the API, because JSON has no `bigint`. Neither the spec nor [ADR-002](ADR-002-money-and-tenancy.md) says which figure is the amount of a split expense.

## Decision

### Splitting quick input

`splitQuickInput` splits on newlines and commas, **except a comma with a digit immediately on both sides**, which stays as a decimal comma. This narrows the wording of section 4. Items are trimmed and empty items are dropped. A part that is only "chia N" joins the one before it (superseded in part by [ADR-028](ADR-028-split-only-piece.md)).

- "cf 35k,grab 52k" gives two items.
- "lẩu 1,2tr" gives one item.
- "35000,40000" also gives one item. This is accepted.

### Reading amounts

`parseVnMoney` reads a string that holds only an amount. It ignores case, surrounding spaces, and the Unicode form (NFC or NFD), accepts an optional "đ" or "₫" suffix, and returns `null` for input longer than 32 characters.

| Unit | Value | Digits allowed after the unit or the decimal mark |
| --- | --- | --- |
| k | 1.000 | 3 |
| tr, củ | 1.000.000 | 6 |
| lít, xị | 100.000 | 5 |

- Digits after a unit are positional: "2tr5" and "2tr50" are 2.500.000, "2tr05" is 2.050.000, "35k5" is 35.500, and "1 lít 2" is 120.000.
- A decimal comma takes any number of digits that the unit allows ("1,25tr"). A decimal dot takes one or two ("1.2tr"). "1.250tr" is `null` because the dot could separate thousands.
- Without a unit, only dot-grouped numbers ("150.000") and plain numbers of 1000 or more ("35000") are read.
- `null` also covers: zero, signed values, "35", comma grouping ("150,000"), the units nghìn, ngàn, triệu, and tỷ, unaccented cu, lit, and xi, leading zeros ("035000"), and any other text next to the amount.
- The result is between 1 and `MAX_VND_AMOUNT`, 999.999.999.999.999 (15 digits). It fits both a PostgreSQL `bigint` and a JavaScript safe integer. Parsing uses string and `bigint` operations only.

### Money on the wire

Money is `bigint` in code and a canonical digit string in JSON, for example `"35000"`. The Zod codecs in `packages/shared` convert in both directions and reject JSON numbers, leading zeros, and more than 15 digits. Stored amounts are positive, an opening balance can be zero, and only the computed wallet balance can be negative. A wallet balance is a sum, so it travels as a total of up to 30 digits like the other sums, not as a single amount of 15.

### Split expenses

The amount of a split expense is **the user's share**. The split also stores `totalAmount`, `peopleCount`, and `myShare`. The client sends `totalAmount` (at least the amount) and `peopleCount` (2 to 100); the server sets `myShare` to the amount.

## Consequences

- A wallet balance drops only by the user's share. If the user paid the whole bill, the balance shows more money than the wallet holds. Tracking what others owe is outside the current specs.
- Two bare amounts joined by a comma without a space are not split.
- `JSON.stringify` throws on `bigint`, so an API response must be encoded with its schema (`z.encode`) before it is serialized.
- A change to the grammar or to `MAX_VND_AMOUNT` changes behavior that the web app and the API share.
- The database enforces `MAX_VND_AMOUNT` as the upper bound of all five stored money columns, so changing the bound also needs a migration.
