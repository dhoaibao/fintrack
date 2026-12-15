# ADR-021: Parsing with AI providers

- Status: Accepted; [ADR-096](ADR-096-quick-add-model-only.md) removes the rule engine from the chain.
- Date: 2026-11-29
- Supersedes: [ADR-018](ADR-018-command-palette.md) (the 20 seconds of a parse; the rest of ADR-018 stands), [ADR-017](ADR-017-quick-add-screen-deviations.md) (the name on the result pill and the skeleton; the rest stands), [ADR-020](ADR-020-ai-providers-screen.md) (the sentence under the chain; the rest stands)

## Context

Slice 6 of the [AI quick add spec](../specs/phase-2-ai-quick-add.md) makes a parse call providers. The user split it into three runs: this one builds the calls and keeps the screens true, the next one the AI states of S02, and the last one the monthly figures of S07. A workspace has up to 5 profiles, each with a timeout of up to 30 seconds, so a chain could take more than 150 seconds, while the browser gave up on a parse after 20. On 2026-11-29 the user chose a limit of 45 seconds for the whole chain, the sentence under the chain, and the name on the skeleton, and approved the rest with the plan of the run.

## Decision

### The chain

- The rule engine runs first. Only the items that it is not certain of are sent, all in one request, to the enabled profiles in chain order. Every outcome but `success` moves on to the next one.
- **The whole chain gets at most 45 seconds,** counted from before the first call. Each profile gets the smaller of its own `timeoutMs` and the time left. When no time is left, the rule engine's result is used. So a profile late in the chain may not be tried, which section 3 of the spec does not provide for.
- Without a valid master key, no stored key is read and nothing is sent.
- The profiles, and the examples that go with them, are read once, before the first call.
- A request holds what section 4 of the spec lists, with the 10 newest correction examples of the workspace, newest first. A connection test sends no example.
- No database transaction is open while a provider is called.
- An answer with a NUL or half of a surrogate pair in a text of an item counts as `schema_mismatch` in a parse: the record could not hold it, and the parse would fail. The connection test, which stores no item, does not check this.
- **Last call:** a parse writes it for each profile that it tried, on the terms of [ADR-019](ADR-019-ai-provider-calls.md). One case is left out: a timeout when the profile had less time than its own limit, because S07 would then say that it did not answer within that limit.

### The parse record and the response

- The response gains `provider`: the id and name of the profile whose result was used, or null for the rule engine. When some items are certain and the others come from a provider, the provider is named.
- `ai_parses.provider_id` holds that profile, and becomes null when the profile is deleted. A profile deleted while it was being called gives null too.
- `ai_parses.first_provider_failed` is true when the first profile of the chain gave no result, also when nothing could be sent to it (an unreadable key, a refused address). It is null when no profile was tried. The monthly figures need it.
- `latency_ms` covers the whole parse, the calls included.
- The `pattern` of an item stays the rule engine's words, whoever read the item.

### The screens

- **Wait:** the browser gives a parse 60 seconds, in S02 and in the command palette.
- **Result pill (S02):** it names the profile that was used, or "Bộ quy tắc". A long name is cut off. The result line stays "Tách được N giao dịch", because only the rule engine splits a sentence into items.
- **Skeleton (S02):** its second line names the first enabled profile of the list that the browser holds, or "Bộ quy tắc" when there is none. It can name a profile for a moment although none is called, for example when every item is certain.
- **Under the chain (S07):** in place of the sentence of the artboard (desktop line 34), which names a fixed 15 seconds: "Nếu một nhà cung cấp lỗi, không trả lời trong thời gian chờ của nó hoặc trả sai định dạng, FinTrack chuyển sang cái tiếp theo. Cả chuỗi chờ tối đa 45 giây, sau đó dùng bộ quy tắc." The drawn sentence about the rule engine follows it.

## Consequences

- Until the next run, S02 does not say that a provider failed. The result pill still names what was used.
- A browser that goes away, or a sentence parsed again, does not stop a chain that is running. It runs to its end and is recorded.
- A proxy in front of the API must wait longer than 60 seconds for a parse. The deployment has to set this.
- A provider answer with the amount "0" next to a share of zero still fails as a whole, so the next provider or the rule engine is used.
