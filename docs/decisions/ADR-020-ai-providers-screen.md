# ADR-020: Provider settings screen before AI parsing, and where it leaves the canvas

- Status: Accepted; [ADR-054](ADR-054-redesign-ai.md) rebuilds the screen and the form.
- Date: 2026-11-29
- Supersedes: ADR-017 (that slice 5 brings back both the button and the sentence of the "Chưa kết nối AI" notice; the rest of ADR-017 stands)

## Context

The S07 artboards (`S-AI-Desktop`, `S-AI-Mobile`) draw the provider settings of an app whose quick add already calls AI, with every settings section built. Run 5c of slice 5 of the [AI quick add spec](../specs/phase-2-ai-quick-add.md) builds the screen on the API of [ADR-019](ADR-019-ai-provider-calls.md); quick add calls a provider only from slice 6. The artboards also leave some needs of the spec undrawn. Where the canvas is followed as drawn, [ADR-004](ADR-004-design-source-of-truth.md) applies; this ADR lists the exceptions. On 2026-11-29 the user chose dnd-kit for the drag, to say plainly that quick add does not use providers yet, and to hide the temperature for Anthropic; the user approved the rest with the plan of the run. Line numbers are those of the snapshot named in [docs/DESIGN.md](../DESIGN.md).

## Decision

### Until quick add calls a provider (slice 6)

- **Under the chain:** the sentence about switching after 15 seconds (desktop artboard line 34) is replaced by "Hiện nhập nhanh vẫn chỉ dùng bộ quy tắc. Thứ tự này sẽ được dùng khi nhập nhanh bắt đầu gọi AI.", followed by the drawn sentence about the rule engine. It shows on both layouts.
- **Failure notice:** "Các lượt nhập đang dùng …" (desktop line 60) is dropped. The notice says what the failure means.
- **Monthly figures** (desktop lines 35–36) are not shown.
- **S02 notice:** "Chưa kết nối AI" gets back its button "Thêm nhà cung cấp AI", which opens the add form of S07. The sentence "Thêm API key để AI hiểu câu dài và tự chia tiền." stays hidden. The notice shows only when the list of profiles has been read and is empty, so not while it loads or when it cannot be read.

### Entry and layout

- **Settings sections:** the "Cài đặt" card lists only "Nhà cung cấp AI".
- **Ways in:** the avatar of both layouts is a link to S07, `/settings/ai-providers`, and "Đăng xuất" stays beside it. The command palette lists "Nhà cung cấp AI" without a shortcut, because the artboard draws none ([ADR-018](ADR-018-command-palette.md)).
- **Phone:** S07 hides the app's header and bottom bar, as the artboard draws a page of its own. Its back button goes back, or to Tổng quan when there is nothing to go back to. The form is a page of its own, and the address holds which form is open (`?provider=`), so the back button of the phone leaves it.
- **Monospace** text uses the font of the system: JetBrains Mono is not loaded.

### The chain

- **Rule engine:** its card is last, without a drag handle (the mobile artboard draws one) and without a way to remove it.
- **A profile that is off** stays in the chain, marked "Đã tắt", because an order names every profile.
- **Drag** uses `@dnd-kit/core` 6.3.1 with `sortable` 10.0.0: the mouse after 8px, a finger after a press of 250ms, or the keyboard, with Vietnamese texts for screen readers. The dnd-kit site calls these packages legacy; their successor was 0.x with an open React 19 report on 2026-11-29. The user chose the stable ones.
- Cards that do not fit one row wrap to a second one.
- The dropped order shows at once. No drag starts while a change is on its way. An order that the API refuses because the profiles changed reloads the list and says so.

### The list

- **Key:** only "••••" and the last 4 characters show. The artboard also draws a prefix such as `sk-ant-`, which FinTrack does not keep.
- "N / 3 chuẩn API" counts the protocols in use.
- With no profile it says "Chưa có nhà cung cấp nào.". With 5, the add button is off and "Tối đa 5 nhà cung cấp" shows.
- **Phone:** a row opens the edit form. It has no test button and no switch of its own, as drawn.
- **Failure notice:** for the first profile in the chain that is on and whose last call failed. Its button reads "Cập nhật key" after a 401, a 403, or an unreadable key, and "Sửa" otherwise. The phone shows the same text as the desktop, not the shorter one of its artboard.

### The form

- **Model** is a text field: there is no list of models to offer, so the drawn dropdown is not built.
- **Base URL** is filled with the usual address of the chosen protocol, unless the user wrote another one, with a line that says whether it holds the version path.
- **Temperature** is hidden for Anthropic. The stored value is kept and sent back to the API.
- **"Chờ tối đa"** offers 5, 10, 15, 20, and 30 seconds, and the stored value when it is none of them. It and the temperature show on a phone too, where the artboard may be cut off before them.
- **Editing** adds a "Bật" switch and "Xóa nhà cung cấp", which asks first. Neither is drawn.
- **Free text:** the line that section 4 of the spec asks for reads "Câu bạn nhập, tên ví, tên danh mục và các ví dụ sửa được gửi nguyên văn cho nhà cung cấp, không lọc hay che thông tin cá nhân.". It stands under the drawn line about the key.
- **Connection test:** with a key typed, it tests what the form shows, also before the profile has a name. With the key blank on edit, it tests the stored profile while protocol, base URL, model, temperature, and timeout are unchanged; otherwise it is off and says "Lưu trước rồi kiểm tra, hoặc nhập lại API key.".
- A base URL that the server refuses although it was not changed gets "Máy chủ không còn cho phép Base URL này. Đổi Base URL và nhập lại API key.", also when a profile is turned on or off.
- A new profile whose save got no answer, or a server error, keeps the form, reloads the list, and says that it may have been saved.

### Texts of a last call

| Outcome | Status | Explanation |
| --- | --- | --- |
| success | "Hoạt động · 1,2 giây" (phone list "Hoạt động · 1,2s", phone chain "1,2s") | in the test: what was read from "cf 35k momo" |
| `http_error` 401, 403 | "Lỗi {status}" | "API key không hợp lệ, hết hạn hoặc bị thu hồi." |
| `http_error` 404 | "Lỗi 404" | "Không tìm thấy địa chỉ hoặc model. Kiểm tra Base URL và model." |
| `http_error` 429 | "Lỗi 429" | "Nhà cung cấp đang giới hạn lượt gọi. Thử lại sau." |
| `http_error` 5xx | "Lỗi {status}" | "Máy chủ nhà cung cấp đang lỗi. Thử lại sau." |
| other `http_error` | "Lỗi {status}", or "Lỗi" without one | "Nhà cung cấp từ chối yêu cầu." |
| `timeout` | "Quá thời gian" | "Không trả lời trong {n} giây." |
| `refused_address` | "Địa chỉ bị chặn" | "Base URL trỏ tới địa chỉ không được phép gọi." |
| `schema_mismatch` | "Sai định dạng" | "Trả lời không đúng mẫu JSON. Thử model khác." |
| `network_error` | "Không kết nối được" | "Không kết nối được tới máy chủ. Kiểm tra Base URL." |
| `key_unreadable` | "Cần nhập lại key" | "Máy chủ không đọc được key đã lưu. Nhập lại API key." |
| no call yet | "Chưa kiểm tra" | — |

The explanation of a timeout names the limit of the profile.

### The key in the browser

- It is held only by the open form and sent only in a request body. Closing the form drops it.
- The calls that carry it are plain functions, not TanStack mutations, which would keep their variables in a cache.
- The field is outside any form element and asks for no autofill (`autocomplete="new-password"` and the ignore attributes of common password managers), so that a saved password is not filled in and sent to a provider. **Known limit:** a browser or a password manager may still offer to save what was typed.

## Consequences

- Slice 6 replaces the line under the chain, brings back the S02 sentence, completes the failure notice, and adds the monthly figures. A settings section that gets built adds its entry to the card.
- A change of a profile sends every setting but the key. So turning a profile on or off from a list that is out of date can undo a change made in another tab since.
- The drag with a finger was tried with touch events in desktop Chrome, not on a real phone, and the screen reader texts were not heard with a screen reader.
- A canvas sync must keep these exceptions.
