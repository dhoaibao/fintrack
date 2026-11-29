# ADR-028: A part that only says how to split

- Status: Accepted
- Date: 2026-11-29
- Supersedes: [ADR-005](ADR-005-quick-input-and-split-rules.md) (that every comma or line break, but a decimal comma, starts a new item; the rest stands)

## Context

On the development app on 2026-11-29, "tiền phòng khách sạn 900k, chia 3" gave two items. `splitQuickInput` cut at the comma. A provider has to answer one item for each part, so it made two of 900.000 đ: the first without a split, the second with a question about "chia 3". Saving both would record 1.200.000 or 1.800.000 đ, while the user's share is 300.000 đ. The rule engine did not ask anything: it gave the second item no amount, and the first one the whole bill. The [AI quick add spec](../specs/phase-2-ai-quick-add.md#3-parsing-quick-add-input) says that the rule engine uses `splitQuickInput` without changing its rules. On that day the user chose to join only "chia N", knowing that other forms stay as they were, and approved the rest with the plan of the run.

## Decision

- A part is **only a split** when, trimmed, it has at most 16 characters and is the word "chia", in any case, white space, and N: digits from 2 to 100 without a leading zero. Nothing else (the limit, and "người" after N, are superseded by [ADR-029](ADR-029-split-people-piece.md), which also covers "chia 3 người" in the table and the consequences below).
- Such a part is no item of its own. It joins the part before it with one space, after a comma or a line break alike. The comma has to go: left in "900k,", it would hide the amount.
- It does not join when it is the first part, or when the part before already holds the word "chia". Nothing joins forward.
- The rule is exactly what the rule engine reads as a split. So a joined item gets the question "“chia N” nghĩa là gì?", or no amount for an income or without one, as when it is typed without the comma.
- `parseVnMoney`, the way the rule engine reads a split, and the instructions to a provider are unchanged. Nothing more is sent: a joined item holds the user's own words.

| Typed after "lẩu 900k," | Joined |
|---|---|
| "chia 3", "Chia 100" | yes |
| "chia 1", "chia 101", "chia 03" | no: not a split to the rule engine |
| "Chia 3.", "chia 3 người", "chia đều 3", "chia đôi", "chia ba", "chia 3 với Nam" | no |
| "chia tiền nhà 500k", "chia 500k cho 3" | no: it has money of its own |

## Consequences

- **Known limit:** the other forms, such as ", chia 3 người" or ", chia đôi", stay two items, and can still be recorded twice. Written without the comma they are one item.
- The limit of 20 items counts the items after joining.
- The evaluation's checker counts the same parts. A label file with ", chia N" needs one `=` line for the joined item.
- Records of earlier parses keep their items.
- With a wallet that is named like "Chia 3", the words after the comma name that wallet, as they do without the comma.

## Rejected

- **Telling the provider to give such a part no amount:** it might not, the first item would stay unsplit, and the rule engine would still be wrong.
- **Joining in the rule engine only:** the app would have two ideas of a part, and the limit and the evaluation would count another one.
- **Dropping an item of a provider that looks double:** it breaks one item for each part, and it would be a guess from the amounts.
- **Joining every form of "chia":** the rule engine would not read them, and could keep the whole bill without asking.
