# ADR-095: The savings jar counts what was set aside

- Status: Accepted
- Date: 2026-12-11
- Supersedes: for what is named here, [ADR-032](ADR-032-budget-slice-1.md) (a jar counts spending only), [ADR-036](ADR-036-goals-and-funds.md) (a contribution changes no jar), and [ADR-040](ADR-040-budget-automation-rules.md) (a jar to set aside shows no transfer)

## Context

A jar counted only the expenses of the categories mapped to it, and no category is mapped to the savings jar. Money moved into a savings wallet left the jar at zero. The user decided that saving is not spending, and that the jar still shows what was set aside.

## Decision

### What is set aside

- The net of the period's transfers: into savings wallets, less out of them. One between two savings wallets counts nothing. A net below zero is 0.
- Savings wallets are those of type savings, archived ones too, and the wallet of every live goal, whatever its type. A payment of a card or a pay-later debt from one of them is money out.
- Only transfers count: no income, opening balance, or balance adjustment.
- The transfer of the leftover move is not counted, as it is what an earlier period did not spend. It is told apart as a transfer that the system made under its title; one that the user types counts.

### Where it shows

- The budget view gives it as `setAside`. The top-level savings jar of 50/30/20 and of the six jars adds it to its spending, such as a debt repayment mapped there. The freedom jar, envelopes, and zero-based are as before.
- It is not spending: `spentTotal`, the category figures, the cash flow, the alerts, the suggestions, and the emergency fund's average do not change.

### Time

- The wallets are read as they are when the view is read: a change of type or a deleted goal counts the open period again.
- A period freezes `setAside` when it closes, and closes when it did before. A period closed earlier reads 0 and keeps its numbers.

## Rejected

- Recording a saving as an expense: the money would leave the books.
- A history of which wallet was a savings wallet when: a migration for a case that a closed period already holds still.
- A new transaction source for the leftover move: a migration, for what its source and title already tell apart.

## Consequences

- If the user renames the transfer of a leftover move, it counts.
- "Budget left", its figure per day, the trend, and the leftover offer still count only spending. Taking off what was set aside is the next change.
