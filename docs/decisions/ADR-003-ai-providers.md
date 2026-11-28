# ADR-003: AI providers for quick add

- Status: Accepted
- Date: 2026-11-26
- Supersedes: —

## Context

Users quick-add with natural-language sentences ("cf 35k, grab 52k momo, lẩu 420k chia 4"). Users bring their own API keys, many models and providers must be supported, and the app must still work without AI.

## Decision

- **API protocols:** support 3 protocols through the `LlmAdapter` interface, one class each:
  - OpenAI-compatible: OpenAI, DeepSeek, OpenRouter, Groq, Ollama, and others.
  - Anthropic Messages.
  - Google Gemini.
- **Result:**
  - Every adapter returns the same `ParsedTx` Zod schema (kind, amount nullable, merchant, categoryId, walletId, occurredAt, split, confidence, question).
  - Each adapter enforces the format in its protocol's own way: JSON schema, tool use, or responseSchema; if unsupported, it falls back to plain JSON and Zod validates it.
- **Processing order:**
  - The rule engine in `packages/shared` runs first; if it is certain enough, the AI is not called.
  - If AI is needed, call providers in `priority` order. On an HTTP error, exceeding `timeout_ms`, or a schema mismatch, move to the next provider.
  - When the chain is exhausted, use the rule engine's result.
- **Calling the AI:** only the backend calls the AI; the browser never sees a key.
- **Key storage:**
  - Encrypted with AES-256-GCM, with a random IV each time; the master key lives in a Docker secret (superseded by [ADR-016](ADR-016-ai-master-key-and-internal-providers.md)), with `key_version` for key rotation.
  - The API returns only `key_last4`. Logs strip the `Authorization` and `x-api-key` headers.
- **`base_url`:** accept https only and block internal addresses, unless the separate flag for self-hosted Ollama is on (superseded in part by [ADR-016](ADR-016-ai-master-key-and-internal-providers.md): instead of the flag, only the operator can allow an internal origin, which may use http on a private network).
- **Learning from corrections:** every time a user corrects an AI result, it is written to `merchant_rules` or used as an example for later calls.

## Consequences

- Adding a new protocol does not touch the parsing logic.
- The "correct on the first try, no edits" figure and per-provider latency come from the `ai_parses` table.
- Each profile needs a connection test endpoint.
