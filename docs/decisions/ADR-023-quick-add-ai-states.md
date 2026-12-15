# ADR-023: The AI states of quick add

- Status: Accepted; [ADR-054](ADR-054-redesign-ai.md) rebuilds the screen; [ADR-096](ADR-096-quick-add-model-only.md) replaces the fallback state and rewrites the notices.
- Date: 2026-11-29
- Supersedes: [ADR-020](ADR-020-ai-providers-screen.md) (the second sentence of the S02 notice, and the sentence left out of the S07 failure notice; the rest stands), [ADR-021](ADR-021-ai-parse-chain.md) (that S02 does not say that a provider failed; the rest stands)

## Context

Slice 6 of the [AI quick add spec](../specs/phase-2-ai-quick-add.md) shows in S02 that AI failed and a fallback is in use. The desktop artboard draws that state (`S-QuickAdd-Desktop.dc.html` lines 68–73): it names who failed and who was tried, with "Thử lại AI" and "Dùng kết quả này". The mobile artboard draws no such state. A parse answered only with the profile that was used. On 2026-11-29 the user chose to show the state only when every provider that was tried failed, the wording of the two sentences below, and the place of the buttons, and approved the rest with the plan of the run.

## Decision

### The parse response

- It gains `attempts`: each profile that was tried, in chain order, with its id, name, outcome, and HTTP status. It is empty when none was tried. It holds nothing that a provider wrote.

### Every provider failed (S02)

- **When:** the rule engine's result stands in although profiles were tried. When a later provider answers, only the result pill names it.
- **Title,** about the first one tried: "{name} không phản hồi" after a timeout, "{name} trả về lỗi {status}" after an HTTP error, and otherwise "{name}: " with the status words of S07.
- **Text:** "Đã thử {the others} rồi dùng bộ quy tắc có sẵn.", or "Đã dùng bộ quy tắc có sẵn." when only one was tried, followed by "Kết quả có thể kém chính xác hơn."
- **Place:** the notice and both buttons stand above the items, on a phone too. The artboard puts the buttons after the items, which with many items is far from the notice. On a phone the buttons are 44px high.
- **"Thử lại AI"** parses the sentence that the field holds now. The new result replaces what was edited.
- **"Dùng kết quả này"** only hides the notice. Saving never waits for it.
- The notice is locked with the items while a save is on its way, or may or may not have happened.
- The command palette shows no state of its own. A result that it hands over shows the notice in S02. After a reload there is no result, so no notice.

### One parse at a time

- While a parse is on its way, no button, shortcut, or retry starts another one, because each can call the providers. Before, a newer parse took the place of the older one. So a sentence that was edited meanwhile can be sent after the answer, which can take 45 seconds. Closing S02 ends the wait in the browser, but not the chain on the server ([ADR-021](ADR-021-ai-parse-chain.md)).

### Two sentences

- **No provider yet (S02):** the second sentence is "Thêm API key để AI đọc những khoản bộ quy tắc chưa chắc và tự chia tiền." The artboard says that AI will understand long sentences, but only the rule engine splits a sentence into items.
- **A failing profile (S07):** "Khi nó lỗi, các lượt nhập chuyển sang {the profiles that are on after it}, sau đó là bộ quy tắc.", or "Khi nó lỗi, các lượt nhập dùng bộ quy tắc." when there is none. The artboard says which providers parses use now, which is not known: the failing one is still tried first.

## Consequences

- The S07 sentence gives the order. Within the 45 seconds of the chain, a profile late in it may still not be reached.
- The browser tests and screenshots reach this state with a profile at `https://localhost` ([ADR-022](ADR-022-e2e-beside-dev.md)), which fails as a blocked address.
