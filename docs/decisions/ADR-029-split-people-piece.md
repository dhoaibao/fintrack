# ADR-029: A split part that names people

- Status: Accepted
- Date: 2026-11-29
- Supersedes: [ADR-028](ADR-028-split-only-piece.md) (that nothing may follow N in a part that is only a split, and the limit of 16 characters; the rest stands)

## Context

ADR-028 left ", chia 3 người" as an item of its own. On the development app on 2026-11-29, with a real provider, "karaoke 600k, chia 3 người" gave two items of 600.000 đ, while the user's share is 200.000 đ. The provider asked about the second one. The choice that it worded as the whole sentence set 200.000 đ, so saving both would record 800.000 đ. The choice that it worded as creating no transaction still held 600.000 đ, because a choice only sets fields of its item: saving both would record 1.200.000 đ. On that day the user chose to join this form too, also without accents.

## Decision

- A part is also **only a split** when "người" or "nguoi" follows N after white space. The rest of the ADR-028 rule stands: the word "chia", N from 2 to 100 without a leading zero, and nothing else.
- Case does not matter. The part is compared in the NFC form, so that a decomposed "người" matches. The joined item keeps the words as they were typed.
- Such a part can have at most 24 characters, which was 16. A decomposed "chia 100 người" has 17. So a part "chia N" of 17 to 24 characters, which has much white space, now joins too.
- The length is checked before the NFC form is made, because making it is quadratic on a long run of combining marks.
- When and how a part joins is unchanged. So is the rule engine: it reads "chia N" as the split, and "người" stays with the other words of the item, as when it is typed without the comma.

| Typed after "karaoke 600k," | Joined |
|---|---|
| "chia 3 người", "Chia 3 Người", "chia 3 nguoi" | yes |
| "chia 3 người.", "chia 3 người nhé", "chia 3 ng", "chia 3người" | no |
| "chia đều 3 người", "chia đôi", "chia 1 người", "chia 101 người" | no |

## Consequences

- **Known limit:** the other forms, such as ", chia đôi" or ", chia đều 3 người", stay two items, and can still be recorded twice.
- Alone, the rule engine keeps "người" in the title and in the words that a merchant rule learns, as in "karaoke người".
- After a bare number, as in "lẩu 900000, chia 3 người", the rule engine reads no amount, as when it is typed without the comma, so the user enters it.
- A provider still decides how it reads the one item: whether it asks, or sets the share itself.
- The evaluation's checker counts the same parts, so such a sentence needs one `=` line.

## Rejected

- **Joining every part that starts with "chia N":** words after N can mean something else, such as "chia 3 lần".
- **Keeping ADR-028 as it was:** the usual way to say with how many people a bill is shared could record it twice.
