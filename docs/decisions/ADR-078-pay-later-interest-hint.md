# ADR-078: The interest hint for a Trả sau with a rate

- Status: Accepted
- Date: 2026-12-07
- Supersedes: in [ADR-037](ADR-037-debts.md), "for a card with a due date" in the priority box, which now reads "for a card or a Trả sau with a due date". The rest of ADR-037 stands.

## Context

The priority box of the first debt adds "Trả đủ trước dd/mm để không mất {số tiền} tiền lãi." for a credit card with a due date, because a card whose payment covers its balance in a month pays no interest. [ADR-076](ADR-076-debt-pay-later-kind.md) gave Trả sau the same rule in the simulation: it is a wallet debt, and clearing it in a month costs no interest. Yet the hint stayed on cards only, so a Trả sau at a rate above 0 had nothing to say about the interest it can avoid. The [debt follow-ups](../specs/debt-followups.md) recorded this as item 8, and on 2026-12-07 the user chose to give Trả sau the hint.

## Decision

- **The hint follows the wallet debts:** a rank-one card or Trả sau with a due date and a month of interest above 0 gets it. Loans do not, as before.
- **The amount** is the same month of interest on what is owed that a card shows.
- At 0%, there is no interest to avoid and no hint, for a card or a Trả sau alike.

## Consequences

- The priority box and the simulation agree on which debts avoid interest by paying in full.
- [DESIGN.md](../DESIGN.md) S06 names no kind for the hint, so it needs no change.

## Rejected

- **Keeping the hint for cards only:** a Trả sau with a rate would be the only debt that avoids interest without being told so.
- **Editing ADR-037 in place:** a change to a recorded rule goes in a new ADR.
