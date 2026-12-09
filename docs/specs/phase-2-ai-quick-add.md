# Phase 2: AI quick add

Status: implemented

## Goal

Add AI quick add: the user types a sentence such as "cf 35k, grab 52k momo, lẩu 420k chia 4", and the app splits it into several transactions, asks when it is unsure, and learns from the user's corrections. It also works without AI, through a rule engine.

This spec states rules, behavior, and acceptance criteria. How to build them is decided in the change that builds each [slice](#slices).

References:

- Design: S02, S07, F03 (AI card), F07 (command palette) in [docs/DESIGN.md](../DESIGN.md). The artboards named below were removed ([ADR-042](../decisions/ADR-042-design-md-source.md)).
- Architecture: [architecture.md](architecture.md).
- Decisions: [ADR-003](../decisions/ADR-003-ai-providers.md), [ADR-005](../decisions/ADR-005-quick-input-and-split-rules.md) (amounts, money on the wire, splits), [ADR-008](../decisions/ADR-008-api-error-contract.md) (errors), [ADR-010](../decisions/ADR-010-transaction-title.md) (title), [ADR-012](../decisions/ADR-012-workspace-routing.md) (workspace routes), [ADR-016](../decisions/ADR-016-ai-master-key-and-internal-providers.md) (master key, internal providers).
- Start condition: phase 1 is `implemented`. Deployment comes after the features ([ADR-015](../decisions/ADR-015-feature-first-delivery-order.md)).

## Requirements

### 1. Ownership and access

- Provider profiles with their keys, parses, merchant rules, and correction examples belong to a workspace and record the user who created them.
- Every new route is under `/api/workspaces/:workspaceId` and is guarded as [ADR-012](../decisions/ADR-012-workspace-routing.md) describes. Every wallet, category, parse, or provider profile referenced belongs to the same workspace.
- No role rule is added; members cannot be added yet.
- The new tables are part of the row-level security work that comes before deployment ([ADR-013](../decisions/ADR-013-workspace-isolation-rls.md)).

### 2. AI providers (module `ai`, screen S07)

- **Profiles:** create, read, change, and delete, with protocol (openai, anthropic, gemini), name, base_url, model, API key, temperature (0–1, default 0.2), `timeout_ms` (1000–30000, default 15000), priority, and enabled.
  - A workspace has at most 5 profiles. A new one goes to the end of the chain, before the rule engine.
  - Leaving the key blank on edit keeps it. Changing the protocol or `base_url` requires entering the key again.
- **Key storage:**
  - Encrypted with AES-256-GCM with a random IV each time. Each stored key records its key version. A tool to rotate keys is out of scope.
  - The master key comes from an environment variable ([ADR-016](../decisions/ADR-016-ai-master-key-and-internal-providers.md)). Without a valid master key, no provider key is stored or used, adding or testing a profile returns an error, and quick add works through the rule engine.
  - A key has at least 12 characters, so that the hint never shows most of it; a shorter one returns `VALIDATION_FAILED` at `apiKey`.
  - **What is protected:** the key given in a profile's key field. For it, the API returns only `key_last4`, no response or log repeats it, it is never put in a URL, and FinTrack sends it only to that profile's provider, to authenticate.
  - A provider result with that provider's key anywhere in a `ParsedTx` field, including a question or an option, is a schema mismatch: no part of it is returned, stored, or logged.
  - **Known limit:** text the user types or pastes anywhere else, even a key, is ordinary text. FinTrack does not look for keys in it, and it is stored, shown, and sent to providers like other text ([section 4](#4-privacy-and-records)).
- **`base_url`:**
  - It is an https URL without user info, query, or fragment. A host written as an IP address, in any notation, is refused.
  - On every outbound call, every address the host resolves to must be a public unicast address. Loopback, unspecified, private, carrier-grade NAT (100.64.0.0/10), link-local, unique local, multicast, and reserved ranges are refused, in IPv4 and IPv6, including any IPv6 form that embeds such an IPv4 address.
  - The connection goes only to an address that passed this check. Redirects are not followed.
  - The only exception is an origin (scheme, host, and port) that the operator lists in a server environment variable. It may use an IP address, and the public-address rule does not apply to it. It may use http only when, on every call, every address it resolves to is loopback, private IPv4 (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16), or IPv6 unique local, and the connection goes only to such an address; otherwise it needs https. Redirects are still not followed. No user or workspace setting adds an exception.
  - Saving a `base_url` that is refused returns `VALIDATION_FAILED` at `baseUrl`. A refusal during a call counts as a failed provider.
- **Provider responses:** a provider's raw response never reaches the client or the logs. Apart from the `ParsedTx` fields of a valid result, the client gets only the outcome (success, HTTP status, timeout, refused address, or schema mismatch) and the latency.
- **Connection test:** sends the fixed sample "cf 35k momo", with the wallet and category lists a parse sends and no examples, and shows the latency and whether the result matches the schema.
- **Fallback chain:** drag to reorder; disabled profiles are skipped. The rule engine is always last and cannot be deleted.
- **Status and monthly figures,** for a calendar month in the workspace timezone: each profile shows the outcome and latency of its last call. The figures are the number of parses, the share [correct on the first try](#6-correct-on-the-first-try), the average latency, and the number of parses in which the first provider tried failed.
- **Other settings sections** on the S07 artboard are not shown until they exist.

### 3. Parsing quick-add input

- **Input:** at most 500 characters and 20 items; more returns `VALIDATION_FAILED`. More than 30 parse and connection-test requests per user per minute return `RATE_LIMITED`.
- **`ParsedTx`** is one schema in `packages/shared`, one per item. Once its missing fields are filled and its question is answered, every valid `ParsedTx` passes the validation of a manual transaction. Text lengths count after trimming.

  | Field | Rule |
  | --- | --- |
  | `kind` | `expense` or `income`. Transfers are not part of quick add |
  | `amount` | VND digit string ([ADR-005](../decisions/ADR-005-quick-input-and-split-rules.md)), or null |
  | `merchant` | 1–100 characters, saved as the transaction title ([ADR-010](../decisions/ADR-010-transaction-title.md)), or null; a blank one becomes null |
  | `categoryId`, `walletId` | An id from the lists sent with the request, or null. Any other id, or a category of the other kind, becomes null |
  | `occurredAt` | A calendar date in the workspace timezone; saved the way the manual form saves a chosen date |
  | `split` | Expense only: `totalAmount` and `peopleCount` (2–100), or null |
  | `confidence` | A number from 0 to 1 |
  | `question` | Null, or a text of 1–200 characters with 2–4 options. An option has a label of 1–60 characters and the field values it sets, which follow the rules above |

- **Split amounts:** FinTrack, not the provider, sets the amount of a split item to ⌊`totalAmount` / `peopleCount`⌋, for a parse result and for a question option. The total and the number of people are stored. The user can still edit the amount, within ADR-005.
  - An item has one total: every split in its result and its options uses the same `totalAmount`; otherwise the output is a schema mismatch. In an item with a split anywhere, FinTrack sets the amount of every choice, the result or an option: the share with a split, and the total without one. The provider's amounts are ignored there.
  - If any split of an item, in its result or in an option, would give a share of 0, the item gets no split, no question, and no amount, so the user enters it.
  - Only an expense can have a split. Choosing any option must give an item that follows the rules of this table; output where one does not is a schema mismatch. When the user gives an item an income category, its split is removed.
- **Rule engine:** a pure function in `packages/shared`. It uses `splitQuickInput` and `parseVnMoney` without changing their rules (superseded for a part that is only "chia N" by [ADR-028](../decisions/ADR-028-split-only-piece.md), and for "chia N người" by [ADR-029](../decisions/ADR-029-split-people-piece.md)). Only it splits the input into items. Matching ignores case and Unicode form. **Every item it returns is a valid `ParsedTx`:** when a rule below cannot give a valid value, that field is null, and no question or split depends on it. The user fills a missing amount, category, or wallet on the screen. For each item:
  - **amount:** read from the runs of consecutive words that `parseVnMoney` accepts. Words that are part of a wallet name found in the item are never read as an amount, a split, or a date. A run inside a longer accepted run does not count, so "1500 k" is one amount of 1.500.000. With no run left, or more than one, the amount is null. A number written with neither a unit nor "đ" is read only when every word after it belongs to a wallet name, a date, or a split, because a later word may say what it counts. A number followed by "rưỡi", with or without accents, gives no amount.
  - **split:** with an amount, "chia N" (N from 2 to 100) raises the question "“chia N” nghĩa là gì?" with two options: "Phần tôi" (a split of the amount among N people) and "Cả bữa" (the whole amount, no split). When the item's kind is income, it gets no question, no split, and no amount.
  - **date:** "hôm nay" or "hôm qua" sets that date; otherwise today.
  - **wallet:** a wallet name found in the item (null when more than one is found); with none, the wallet of the matched merchant rule; otherwise the workspace's oldest wallet.
  - **category:** the words left after the amount, split, date, and wallet words must equal a merchant rule pattern of the workspace. Otherwise the category is null.
  - **kind:** the kind of the category; `expense` without one.
  - **merchant:** the title of the matched merchant rule when it has one ([ADR-085](../decisions/ADR-085-merchant-rule-title.md)); otherwise the left-over words, or null when there are none or they are longer than 100 characters.
  - An item is **certain** when amount, category, and wallet are known and no question is open. Its confidence is 1.
- **Processing order:**
  1. The rule engine runs first. A certain item is never sent to a provider.
  2. The other items are sent to the first enabled provider. It returns exactly one `ParsedTx` for each item sent. Another count, or output that fails the schema, is a schema mismatch. Extra fields are ignored.
  3. On an HTTP error, a timeout, a refused address, or a schema mismatch, the next provider is tried. When none is left, or there is none, the rule engine's result is used, and the UI says so.
- **`LlmAdapter` interface** with 3 classes: OpenAI-compatible, Anthropic Messages, Google Gemini. Each enforces the output format in its protocol's own way and falls back to plain JSON if the protocol does not support a schema.

### 4. Privacy and records

- **Sent to a provider:** only the text of the items that are not certain; the workspace's wallet and category names and ids, and each category's kind; today's date; and up to 10 of the workspace's most recent correction examples (item text and corrected result). FinTrack adds no other data: no balances, no other transaction data, no notes, no name or email from any account, and nothing from any key field except that provider's own key, used to authenticate.
- **Free text goes as written:** item text, wallet and category names, and example text are neither filtered nor masked, so they can carry personal information the user typed. The S07 form that adds a provider says this in Vietnamese. The line is not on the S07 artboard.
- **Stored:** every submitted parse is recorded in `ai_parses` with input text, provider, latency, status, result, and corrections. It is kept with the workspace data until the user deletes that data; account and data deletion is in [phase 4](phase-4-public-launch.md).
- **Logged:** never input text, amounts, prompts, provider response bodies, or keys. Logs may hold ids, provider, status, and latency.

### 5. Confirm and save

#### Screen S02

- **Opening:** on desktop, the "Nhập AI" button on the hero, or the command palette. On mobile, the "Nhập AI" button on the hero, or pressing and holding the Add button. On desktop, ⌘↵ (Ctrl+Enter) starts parsing.
- **Each item:**
  - Has a label with its confidence as a percentage: "Chắc chắn" from 90%, "Khá chắc" from 70%, and "Cần bạn xác nhận" below that, with an open question, or with a missing amount, category, or wallet.
  - Amount, category, wallet, and date are editable.
- **Questions:** an item with a question shows its options; choosing one fills its fields. Items that need confirmation come first on mobile.
- **Saving:**
  - "Lưu N giao dịch" is enabled only when every item has an amount, a category, and a wallet, and no question is open.
  - It saves all the submitted items or none. Each item passes the same validation as a manual transaction. An item of a parse becomes a transaction at most once, however often it is submitted.
  - A saved transaction records that it came from quick add and from which parse. S03 shows the "AI" badge on it. Manual transactions are unchanged.
- **After saving:** a "Đã lưu N giao dịch" toast with an 8-second "Hoàn tác" (undo), which removes all N; the new transactions are lightly highlighted at the top of the list.
- **States:** parsing (skeleton, input still editable), AI failed and a fallback is in use ("Thử lại AI", "Dùng kết quả này"), and no API key yet.

#### Command palette (F07, desktop)

- Opens with ⌘K (Ctrl+K) or the "Tìm" button in the top bar; Esc closes it.
- **Text without a readable amount:** offers the screens and actions that exist and match it, with the keyboard shortcuts the artboard shows for them.
- **Text with an amount:** shows a "Thêm giao dịch" preview made by the rule engine, with amount, category, wallet, and date.
- While the user types, nothing is sent to a provider and no parse is recorded.
- **↵ on a preview:** when the text is exactly one certain item, it is saved directly, with the same record, toast, and undo as S02. Otherwise S02 opens with the text and parses it.

#### Pending items (last slice)

- The S03 artboard is not required; the screen is built from the existing UI and tokens ([ADR-031](../decisions/ADR-031-pending-items.md)).
- "Lưu các khoản đã chắc" saves the items that are ready, and the others wait as pending items in the S03 "Cần xác nhận" list.
- A pending item is not a transaction: it counts in no balance and no total until it is confirmed.
- Until this slice, S02 shows neither that action nor the text about it.

### 6. Correct on the first try

- The baseline of an item is its parse result with the chosen question option, if any, applied. A saved parse is correct on the first try when every saved item equals its baseline in kind, amount, category, wallet, date, and split, and no item was added or removed. So choosing an option is not an edit, while changing one of those fields afterwards is. Changing only the title is not an edit. A parse that is never saved is not counted.
- **Evaluation** (dropped by [ADR-030](../decisions/ADR-030-no-ai-evaluation.md): the four points below are not required; the definition above stays):
  - 200 real inputs, each with its expected items labeled by the user. The inputs and labels stay outside git.
  - They run through the whole processing order with one reference provider profile that the user chooses then, with the evaluation workspace's wallets and categories and no merchant rules or examples.
  - An input is correct when its items match the labels in the fields above. An item with a question is correct when one of its options gives the expected values.
  - The result is committed as an "Evaluation result" section of this spec: protocol, model, date, number of inputs, share correct, share correct that needed a question, misses per field, and the rule engine's share alone. It quotes no input text.

### 7. Learning from corrections

- When a save succeeds, the parse result is compared with the saved version.
- Setting or changing the category or wallet of an item creates or updates the merchant rule for its left-over words (as the rule engine finds them), for example "cf" → "Cà phê" (coffee), "grab" → "Di chuyển" (transport). An item with no left-over words creates no rule. The rule also keeps the title that was saved, and a change of the title alone sets the title of an existing rule ([ADR-085](../decisions/ADR-085-merchant-rule-title.md)).
- For each corrected item, the pair (item text, corrected result) is stored as an example for later calls.
- "Ghi nhớ cách tôi sửa" (remember my corrections) is on by default. When it is off, no rule and no example is written.
- Undo does not remove what was learned.

## Slices

Each slice is its own change, built in this order.

1. **Rules:** `ParsedTx` and the rule engine in `packages/shared`.
2. **Quick add without AI (API):** parsing, saving and undo, parse records, transaction source, learning, and input limits.
3. **S02 screens** on the rule engine, and the "AI" badge in S03.
4. **Command palette.**
5. **Providers and S07:** profiles, key storage, `base_url` rules, the three adapters, connection test, and chain order.
6. **AI parsing:** the fallback chain, what is sent and logged, the S02 AI states, and the monthly figures.
7. **Evaluation.** (dropped by [ADR-030](../decisions/ADR-030-no-ai-evaluation.md))
8. **Pending items:** S03 design and save behavior are decided in [ADR-031](../decisions/ADR-031-pending-items.md).

A slice that adds a route extends the isolation test of AC-8.

## Acceptance criteria

- **AC-1** (slice 6): With mock providers, when provider 1 returns 500, provider 2 is used; when both exceed the timeout, the rule engine's result is used; the UI names what was actually used.
- **AC-2** (slice 5): No endpoint returns the key given in a profile's key field, and a log scan after profile changes and connection tests finds no key and no provider response body. A mock provider that returns the key in a result field fails the connection test with a schema mismatch. A key shorter than 12 characters is refused, and the error does not repeat it.
- **AC-3** (slice 5): Tests refuse an IP-address host, a host that resolves to an internal address, and a redirect; allow an operator-listed origin, including http to a loopback or private address; refuse a listed http origin that resolves to a public address; and require the key again after a `base_url` or protocol change.
- **AC-4** (slice 7, dropped by [ADR-030](../decisions/ADR-030-no-ai-evaluation.md), not required): In the evaluation of section 6, at least 90% of the 200 inputs are correct on the first try, and the result section is committed.
- **AC-5** (slice 2): With no API key, "cf 35k" and "xăng 80k momo" each give an item with the right amount (and the MoMo wallet for the second, when a wallet has that name), which can be saved once its missing fields are chosen.
- **AC-6** (slice 2): After the category of "cf" is corrected once, "cf 30k" gets the right category and is certain, so no provider is needed.
- **AC-7** (slice 3): S02 on desktop and mobile matches the canvas artboards, and touch targets on mobile are at least 44px. Exceptions: the pending-items action and text (until slice 8), the secondary button tone ([ADR-031](../decisions/ADR-031-pending-items.md)), and the jar line in the toast.
- **AC-8** (slice 2): On every new route, a non-member gets 403, and references to another workspace are refused.
- **AC-9** (slice 1): Unit tests cover the rule engine rules, including "hôm qua", "xăng 1500 k" giving 1500000, two separate amounts giving no amount, "100k chia 3" giving a share of 33333 with total 100000 and 3 people, and a certain item only when nothing is missing. They also show that a zero share, from the rule engine or from a `ParsedTx` shaped like a provider's, leaves no split, question, or amount; that "chia N" on an item with an income category does the same; and that a provider-shaped option giving a split to an income fails the schema. For provider-shaped items with a split in the result or only in an option, every choice without a split gets the total whatever amount was sent, and two different totals fail the schema. Every item the tests get from the rule engine passes the `ParsedTx` schema, including "lẩu chia 4" (no question or split) and more than 100 left-over characters (no merchant). A blank merchant, also one set by a question option, becomes null, and such an item, once its missing fields are filled, passes the validation of a manual transaction. With a wallet named "Quỹ 2026", "cf Quỹ 2026" has no amount, so it is not certain, and "cf 35k Quỹ 2026" gives 35000 and that wallet. "cf 1.250 tr", "cf 1.250 trđ", "cf 2000 triệu", "cf 2000 usd", "cf 35000 trà đá", and "cf 2tr rưỡi" give no amount, so they are not certain.
- **AC-10** (slice 2): A save with one invalid item creates nothing; submitting the same items twice creates each transaction once; undo removes all of them; a batch holding an item with a blank merchant saves.
- **AC-11** (slice 4): Typing in the command palette sends nothing to a provider and records no parse; ↵ saves directly only for exactly one certain item and otherwise opens S02; the palette matches F07 for the screens that exist.
- **AC-12** (slice 8): A pending item changes no balance or total until it is confirmed.
- **AC-13** (slice 6): Tests check that a certain item is never sent, that a provider request holds only what section 4 lists, and that parse logs hold no input text, amount, prompt, response body, or key. When a mock provider returns the key in a result field, the next provider or the rule engine is used, and the key is in no response, parse record, example, or log.
- **AC-14** (slice 5): S07 matches the canvas artboard for the sections that exist, plus the line of section 4 about free text.
- **AC-15** (slice 2): Tests show that choosing a question's option and then saving counts as correct on the first try, and that changing a compared field after choosing does not.

## Out of scope

- Voice input and receipt scanning: the buttons exist in the UI but stay in a "coming soon" state.
- Transfers through quick add.
- The "AI" filter in S03, and the jar line in the "saved" toast (budgets come in phase 3).
- A tool to rotate the master key.
- Supplying a default AI key to users who have none.
- Budgets, goals, debts.
