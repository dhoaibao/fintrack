# ADR-017: Quick-add screen before AI, and where it leaves the canvas

- Status: Accepted; [ADR-054](ADR-054-redesign-ai.md) rebuilds the screen; [ADR-096](ADR-096-quick-add-model-only.md) removes the rule engine that its result line names.
- Date: 2026-11-28
- Supersedes: —

## Context

The S02 artboards (`S-QuickAdd-Desktop`, `S-QuickAdd-Mobile`) draw quick add with AI connected. Slice 3 of the [AI quick add spec](../specs/phase-2-ai-quick-add.md) builds the screen on the rule engine alone: providers and S07 come in slice 5, the AI states in slice 6, and pending items in slice 8. The artboards also leave some needs of the spec undrawn. Where the canvas is followed as drawn, [ADR-004](ADR-004-design-source-of-truth.md) applies; this ADR lists the exceptions. On 2026-11-28 the user chose to show the notice without its button and its second sentence, a result line that does not claim AI, the X button, the back button, and no label on a completed item; the others are defaults of the plan or were found while building. Line numbers are those of the snapshot named in [docs/DESIGN.md](../DESIGN.md).

## Decision

### Until a provider can be added (slice 5)

- **Notice:** "Chưa kết nối AI" (desktop artboard line 76) shows without its "Thêm nhà cung cấp AI" button, and without its second sentence, "Thêm API key để AI hiểu câu dài và tự chia tiền.", because the user cannot act on either. Slice 5 brings both back.
- **Result line:** nothing claims that AI read the text. "AI tách được N giao dịch" (desktop line 35) reads "Tách được N giao dịch", and the pill names "Bộ quy tắc" in place of a model, with the time that the browser measured. The skeleton (desktop line 64) says "Bộ quy tắc" the same way. The feature keeps the name "Nhập AI".

### What the artboards do not draw

- **Leaving an item out:** each item has a small round X button, labelled "Bỏ khoản này". The spec lets a save leave items out, and no artboard has a control for it. On desktop it ends the first line of the card; on mobile it ends the row of chips, so that it takes no room from the title and the amount. The last item has none, and there is no undo for it: parsing again brings every item back.
- **Back on mobile:** the results view (mobile lines 46–67) has no way back to the text. A round back button stands before "N giao dịch" and keeps the text.
- **Before the first parse on desktop:** only the state with results is drawn. The desktop dialog then shows the sample sentences and the "Phân tích" button of mobile view 01 (mobile lines 33–35), and the notice.
- **Turning learning off on mobile:** the mobile results view has no "Ghi nhớ cách tôi sửa" box (mobile lines 46–67). It shows above the save button, as on desktop, so that the setting of section 7 of the spec can be turned off on a phone too.
- **An edited sentence:** when the field no longer holds the sentence that was parsed, the results say "Câu đã sửa. Kết quả bên dưới là của câu trước." They can still be saved as they show.
- **A save without an answer:** a save or an undo is sent even when the browser says it is offline, and counts as unanswered after 20 seconds, so that S02 never stays locked in silence. When nobody knows whether a save happened (no response, or a server error), S02 says so and allows only saving the same parse again, which cannot create anything twice. The items stay as they were sent, and nothing new is parsed, also after S02 is closed and opened again. It ends when the API answers that the items are saved, or refuses them in a way that shows they were not. **Known limit,** accepted by the user on 2026-11-28: the app keeps this only while it stays loaded and signed in. After a reload or a sign-out it is forgotten, with the sentence, and the same sentence entered again can then save the items twice.
- **Parsing with a pointer:** the hint "⌘ ↵ để phân tích" is also a button, so that the desktop results view can parse again. Its key is named for the device (the wording is superseded by [ADR-027](ADR-027-toast-placement-and-key-hints.md)).

### Items and saving

- **An item the user completed:** once it has an amount, a category, and a wallet, and no open question, it drops "Cần bạn xác nhận" and its colored ring. The rule engine only says certain or not, so the label would otherwise stay on an item that is ready to save. This narrows the label rule of section 5 of the spec, which applies as written to an item as it was parsed.
- **Save button on mobile** (superseded for slice 8 by [ADR-031](ADR-031-pending-items.md)): it reads "Lưu N giao dịch" on every layout. "Lưu cả 3" (mobile line 67) makes sense only next to the pending-items action, which is not shown until slice 8.
- **Helper line of a question** (superseded for slice 8 by [ADR-031](ADR-031-pending-items.md)): only "Chọn một đáp án là lưu được cả N." shows, and only when that answer is all the save still needs. The rest of the drawn line is about pending items.

## Consequences

- A canvas sync must not remove the X and back buttons.
- Slice 5 restores the notice button and sentence. Slice 6 brings the real provider name to the result pill and the skeleton. Slice 8 revisits the save buttons and the helper line.
