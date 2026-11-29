# ADR-025: The label file of the evaluation, and its checker

- Status: Accepted
- Date: 2026-11-29

## Context

Section 6 of the [AI quick add spec](../specs/phase-2-ai-quick-add.md) evaluates parsing on 200 real inputs that the user labels and keeps outside git. It does not say how a label is written, or what some inputs count as. The user writes the labels alone, so a later change of format or rules would mean labeling again. On 2026-11-29 the user chose the format and the rules below, and Vietnamese messages, and approved the rest with the plan of the run.

Slice 7 is built in more than one run. This one checks the file. It calls no provider and scores nothing.

## Decision

### The file

- It is at `~/fintrack-eval/inputs.txt`, outside the repository. How to write it, with a made-up example, is in [the runbook](../runbooks/check-evaluation-labels.md).
- It is plain UTF-8 text of at most 1 MiB, read line by line. A blank line and a line that starts with `#` are ignored.
- **Header,** before the first input: `hôm nay:` (the date that every relative date counts from, 2026-11-29 for this set), `ví:` and `chi:` are needed; `thu:` and `bỏ qua:` are not. Lists are separated by commas. So a name cannot hold a comma: written with one, it reads as two names. A name cannot hold `|`, has at most 100 characters, and is in one list once.
- **Input:** `>` and the sentence as typed, under the limits of a parse.
- **Labels:** one `=` line for each piece of the input, in order: `amount | category | wallet | date`.
  - **Amount:** digits with an optional `k` or `tr`, or digits grouped by dots without a unit. `/N` after it, N from 2 to 100, is a split of that total among N people, for an expense only. The reader of `parseVnMoney` is not used, because it is part of what is evaluated.
  - **Category:** needed. Its list gives the kind. A name that is in both `chi` and `thu` is written `-name` for the expense and `+name` for the income.
  - **Wallet:** empty is the first one of `ví:`.
  - **Date:** empty is `hôm nay:`, `-N` is N days before it, or `YYYY-MM-DD`.
  - `= x` is a piece that is not a transaction.
  - The title and the confidence are not written: they are not compared.
- Names match ignoring case and Unicode form.

### What the labels mean

- A label is what the user would save. None says that a field should stay empty.
- The category must be the very one: a parent of it is a miss.
- An input that the app splits into another number of pieces stays in the set, with a label for every real item, and will count as a miss. So will a piece labeled `x`.
- A sentence with a transfer is not written down; `bỏ qua:` says how many were left out.
- The lists hold the user's wallet names, and the default categories or the user's own. They do not change once labeling has started.
- **Held out:** every 4th input, in the order of the file. Of these only the score will be shown, not what they missed, and nothing is tuned on them. So new inputs go at the end of the file.

### The checker

- `pnpm eval:check`, with an optional path, from `apps/eval`. Node runs its TypeScript as it is. The package has no build, so no production build holds it; in `apps/api` it would have been part of the image.
- It reads that one file and nothing else of the user's: no database, key, `.env`, port, or network. So `pnpm dev` stays up. It needs the build of `packages/shared`.
- **It quotes nothing from the file,** in any message, so its output can be passed on. An issue gives a line number, a field, and a reason, in Vietnamese.
- It lists at most 50 issues, errors before warnings, and counts the rest. An unfinished set is valid.
- Exit code: 0 without errors, also with warnings; 1 with errors; 2 when the file cannot be read.
- Text is capped before it is normalized, because Node takes quadratic time to normalize a long run of combining marks.

## Not decided yet

The reference profile, the number of runs, how a failed call is scored, which option a miss is charged to, and whether the report adds shares by field. Section 6 asks for the share of the rule engine alone, which is 0% by construction: without merchant rules it gives no category.

## Consequences

- The runner of a later run reads the same file with the same reader.
- Inserting an input in the middle moves which inputs are held out.
