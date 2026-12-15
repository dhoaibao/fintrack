# ADR-026: A wallet that the provider leaves empty

- Status: Accepted; [ADR-096](ADR-096-quick-add-model-only.md) gives an empty wallet the first active one.
- Date: 2026-11-29

## Context

In a parse, the result of a provider replaces the rule engine's result for each item that was sent. A provider may answer `walletId: null`: it is told to do so when it is unsure, and an id that is not in the list becomes null. So the wallet that the rule engine had chosen was lost, and the user had to pick one. In the history of the development data on 2026-11-29, 7 of 13 results of a provider had no wallet although the text named none. In the [evaluation](../specs/phase-2-ai-quick-add.md#6-correct-on-the-first-try) an empty field is a miss. The spec does not say what an empty wallet of a provider becomes. On 2026-11-29 the user chose the rule below, knowing its limit, and to leave the confidence as it is.

## Decision

- An item of a provider whose `walletId` is null gets the `walletId` that the rule engine gave the same item ([section 3](../specs/phase-2-ai-quick-add.md#3-parsing-quick-add-input)): the one wallet that the item names; with none, the wallet of the matched merchant rule, or else the oldest wallet (the first wallet of the workspace's order since [ADR-065](ADR-065-redesign-wallets.md), which supersedes "oldest"). It stays null when the item names more than one wallet.
- A wallet that the provider chose is kept, also when the rule engine had another.
- Only the wallet of the item changes. An option of a question that sets no wallet takes it, as it took the item's before. The confidence stays the provider's.
- Nothing more is sent to a provider, and the instructions to it are as they were.

## Consequences

- **A limit:** a text that names a wallet which the workspace does not have, such as "bằng thẻ", gets the usual wallet when the provider leaves it empty. The user has to notice before saving. Without AI the rule engine does the same.
- The label of such an item follows the provider's confidence, so it can read "Chắc chắn".
- The record keeps the filled wallet. Saved as it is, it is no correction: it can be correct on the first try, and it teaches no rule and makes no example. A change of it counts and teaches as before.
- An option that names a wallet which is not in the list still sets none.

## Rejected

- **Only changing the instructions:** a provider might still leave it empty.
- **Filling only when the item names no wallet:** with "grab 52k momo", the named wallet is the surest choice.
- **Always taking the rule engine's wallet when the item names none:** it would throw away a choice of the provider, which can come from earlier corrections.
