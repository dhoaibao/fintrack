# Check the evaluation labels

## Purpose

Write the inputs and labels of an AI quick add evaluation, and check the file offline ([ADR-025](../decisions/ADR-025-evaluation-labels.md)). Nothing is sent anywhere, and `bun run dev` can stay up.

The evaluation is no longer part of Phase 2 ([ADR-030](../decisions/ADR-030-no-ai-evaluation.md)). Nothing needs this file; this runbook is for taking the work up again.

The file holds what you really typed. Keep it outside the repository, and leave out sentences with anything sensitive: an evaluation would send each one to an AI provider.

## Prerequisites

- The setup of [Run local development](run-local-dev.md): Node.js, Bun, and `bun install --frozen-lockfile`. No database or Docker.
- A build of `packages/shared`, which `bun run dev` and `bun run build` make.

## Steps

1. Create `~/fintrack-eval/inputs.txt`. This made-up example shows every form:

   ```text
   # Tập đánh giá nhập nhanh — không đưa vào git
   hôm nay: 2026-11-29
   ví: Tiền mặt, MoMo, VCB
   chi: Ăn uống, Cà phê, Di chuyển, Hóa đơn, Mua sắm, Giải trí, Sức khỏe, Học tập, Khác
   thu: Lương, Thưởng, Thu nhập khác

   > cf 35k
   = 35k | Cà phê

   > grab 52k momo, cơm tấm 45k
   = 52k | Di chuyển | MoMo
   = 45k | Ăn uống

   > lẩu 420k chia 4
   = 420k/4 | Ăn uống

   > hôm qua đổ xăng 80k vcb
   = 80k | Di chuyển | VCB | -1

   > trà sữa 70k, gửi xe 5k hôm 25/11
   = 70k | Ăn uống
   = 5k | Di chuyển | | 2026-11-25

   > lương tháng 11 15tr vcb
   = 15tr | Lương | VCB

   > mua sách 120k, thưởng cuối năm 2tr
   = 120k | Học tập
   = 2tr | Thưởng

   > cf 30k, nhớ gọi mẹ
   = 30k | Cà phê
   = x
   ```

2. Put your own names in `ví:`, `chi:`, and `thu:` before the first input, and do not change them after that. The first wallet is the one that an empty wallet field means, so list your oldest wallet first. A name cannot hold a comma or `|`.

3. For each input, write `>` and the sentence as you would type it in the app, then one `=` line for each piece. The app splits on commas and line breaks only, and keeps a comma between two digits. So "cf 35k và bánh mì 20k" is one piece: still write both labels. A part that is only "chia N" or "chia N người" (also "nguoi"), N from 2 to 100, joins the part before it ([ADR-028](../decisions/ADR-028-split-only-piece.md), [ADR-029](../decisions/ADR-029-split-people-piece.md)): "lẩu 900k, chia 3 người" is one piece with one label, while "lẩu 900k, chia đôi" is two.

   | Field of a `=` line | How to write it | Empty |
   | --- | --- | --- |
   | Amount | `35000`, `1.250.000`, `35k`, `15tr`; not `1tr2` or `1,2tr`. `420k/4` is your share of 420.000 split among 4; `420k` is the whole bill | Not allowed |
   | Category | A name of `chi:` or `thu:`, the most exact one. If both lists hold it, `-Tên` is the expense and `+Tên` the income | Not allowed |
   | Wallet | A name of `ví:` | The first wallet |
   | Date | `-1` is the day before `hôm nay:`, `-3` three days before, or `2026-11-25` | `hôm nay:` |

   Write `= x` for a piece that is not a transaction.

4. Do not write down a sentence with a transfer between wallets. Count them, and put the number in the header, for example `bỏ qua: 3`.

5. **Add new inputs at the end of the file only.** Every 4th input is held out to check that later tuning is not made for the test. An input added in the middle moves which ones those are.

6. Check the file as often as you like, also before it has 200 inputs. From the repository root:

   ```bash
   bun run eval:check
   ```

   For a file somewhere else: `bun run eval:check path/to/file.txt`. A relative path starts at the repository root.

## Verify

The last line counts what the file holds. The file is ready when it says 200 for `số câu` and `lỗi 0`. Read each warning (`cảnh báo`): it is either what you meant, such as a sentence that the app cannot split, or a mistake in the labels.

For the example above, the command prints:

```text
số câu 8, số khoản 11, đánh dấu x 1, giữ kín 2, chuyển tiền đã loại 0, cảnh báo 0, lỗi 0
```

## Troubleshooting

- **`error: script "eval:check" exited with code 1`:** Bun adds this line when the file has errors. The lines above it say what they are.
- **No message names your text.** An issue gives the line number only, so open the file at that line.
- **`không đọc được file: không tìm thấy`:** the path is wrong, or the file is not at `~/fintrack-eval/inputs.txt` yet.
- **`ERR_MODULE_NOT_FOUND` for `@fintrack/shared`:** run `bun run build`.
