# Phase 2: First deployment and AI quick add

Status: draft

## Goal

Deploy FinTrack to the VPS with nightly backups so Bao can use it for real on a phone. Then add AI quick add: the user types a sentence such as "cf 35k, grab 52k momo, lẩu 420k chia 4", and the app splits it into several transactions, asks when it is unsure, and learns from the user's corrections.

References:

- Design: S02, S07, F03 (AI card), F07 (command palette) in `docs/design-assets/`; rules in [docs/DESIGN.md](../DESIGN.md).
- Architecture: [architecture.md](architecture.md).
- Decisions: [ADR-003](../decisions/ADR-003-ai-providers.md).
- Start condition: phase 1 is `implemented`.

## Requirements

### 1. First deployment

- Settle the domain name and VPS (open decision in architecture.md); record the choice in a new ADR.
- **Before the first deployment:** PostgreSQL Row-Level Security is implemented and its isolation test passes, as [ADR-013](../decisions/ADR-013-workspace-isolation-rls.md) defines them.
- Production `infra/docker-compose.yml`: Caddy, api, worker, PostgreSQL, backup. Open only ports 80 and 443.
- **Caddy:** automatic TLS, serves the web static files, forwards `/api` to api, sets security headers.
- **GitHub Actions:** build image → push to GHCR → deploy over SSH. Deployment touches the remote, so the user must run or approve it.
- **Backup:**
  - Nightly `pg_dump`, encrypted, pushed to S3 storage outside the VPS.
  - Keep 7 daily, 4 weekly, and 6 monthly copies.
- **Runbooks:**
  - `docs/runbooks/deploy-production.md`.
  - `docs/runbooks/restore-backup.md`.

### 2. AI providers (module `ai`, screen S07)

- **Profiles:** CRUD for provider profiles with protocol (openai, anthropic, gemini), name, base_url, model, api key, temperature, timeout_ms, priority, enabled.
- **Key storage:**
  - Encrypted with AES-256-GCM, master key in a Docker secret, with `key_version`.
  - The API returns only `key_last4`.
- **`base_url`:**
  - Accept https only.
  - Block localhost, 127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, and link-local.
  - A separate flag exists for self-hosted Ollama.
- **Connection test:** send a sample sentence; return the latency and whether the result matches the schema.
- **Fallback chain:** drag to reorder; the rule engine is always last and cannot be deleted.
- **Monthly figures:** number of parses, share correct on the first try with no edits, average latency, number of times a fallback was needed.

### 3. Parsing quick-add input

- **`LlmAdapter` interface** with 3 classes: OpenAI-compatible, Anthropic Messages, Google Gemini.
  - Each class enforces the output format in its protocol's own way; if the protocol does not support JSON schema, it falls back to plain JSON.
- **`ParsedTx` schema** in `packages/shared`, exactly as in [ADR-003](../decisions/ADR-003-ai-providers.md).
- **Processing order:**
  1. The rule engine runs first: split the input, read money amounts, match `merchant_rules`.
  2. Items that are certain enough do not call the AI.
  3. The remaining items are sent to the AI with the list of wallets, categories, today's date, and up to 10 of the user's most recent corrected examples.
  4. On an HTTP error, timeout, or schema mismatch, move to the next provider; when the chain is exhausted, use the rule engine's result and say so clearly in the UI.
- Record every parse in `ai_parses`, including provider, latency, status, and result.
- Rate limit: 30 parses per minute per user.

### 4. Confirm and save (screen S02)

- **Desktop:**
  - Opened with the "Nhập AI" (AI input) button on the hero or with ⌘K.
  - The command palette recognizes a sentence containing a money amount and shows a preview of the result.
- **Mobile:** a sheet opened from the Add button or the "Nhập AI" button on the hero.
- **Each item:**
  - Has a confidence label: "Chắc chắn" (certain), "Khá chắc" (fairly sure), "Cần bạn xác nhận" (needs your confirmation).
  - Category, wallet, and date are all editable through chips.
- **Items that need confirmation:**
  - Show a question with answer options, for example whether "chia 4" (split 4 ways) means my share or the whole meal.
  - Once an answer is chosen, all items can be saved.
- **"Lưu các khoản đã chắc"** (save the certain items): saves the certain items immediately. Unclear items wait in the "Cần xác nhận" (needs confirmation) list in S03.
- **States:** parsing (skeleton), AI failed and a fallback is in use, no API key yet.
- **After saving:** a "Đã lưu N giao dịch" (saved N transactions) toast with an 8-second "Hoàn tác" (undo); the new transactions are lightly highlighted at the top of the list.

### 5. Learning from corrections

- On save, compare the AI result with the user's corrected version.
- Changing the category or wallet for a keyword creates or updates `merchant_rules`, for example "cf" → "Cà phê" (coffee), "grab" → "Di chuyển" (transport).
- Store the pair (original input, correct result) as an example for later calls.
- A "Ghi nhớ cách tôi sửa" (remember my corrections) option is on by default.

## Acceptance criteria

- **AC-1:** The app runs on the VPS over HTTPS; the nightly backup runs and a test restore has succeeded following the runbook.
- **AC-2:** Test with mock providers: provider 1 returns 500 → provider 2 is used; both exceed the timeout → the rule engine is used; the UI shows the provider actually used.
- **AC-3:** No endpoint returns a full API key; logs contain no keys (a test scans the logs).
- **AC-4:** A `base_url` pointing to an internal address is rejected while the Ollama flag is off (tested).
- **AC-5:** An evaluation set of 200 real inputs lives in `apps/api/test/fixtures/quick-add-eval.jsonl`; at least 90% are correct on the first try with no edits.
- **AC-6:** With no API key at all, quick add still works through the rule engine for single-item inputs ("cf 35k", "xăng 80k momo").
- **AC-7:** After the category of "cf" is corrected once, the next input "cf 30k" gets the right category without calling the AI.
- **AC-8:** The S02 desktop and mobile flows match the canvas artboards; touch targets on mobile are at least 44px.

## Out of scope

- Voice input and receipt scanning: the buttons exist in the UI but stay in a "coming soon" state.
- Supplying a default AI key to users who have none.
- Budgets, goals, debts.
