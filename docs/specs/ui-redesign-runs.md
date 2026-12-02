# UI redesign: automatic runs

Status: draft

The user approved these runs on 2026-12-02. This file records them and the decisions taken in them. It grants no approval of its own.

## Goal

Build parts 3 to 12 of the [UI redesign](ui-redesign.md), one run per part, then remove the old looks and turn on the theme choice, answering later questions with the recommended option.

## Runs

| Order | Run | What | Part of the redesign |
| --- | --- | --- | --- |
| 1 | `redesign-app-shell` | Sidebar and rail, account menu, phone bottom bar, command palette | 3 |
| 2 | `redesign-overview` | The overview and its modals; the current asset chart stays | 4 |
| 3 | `redesign-transactions` | Transactions, the transaction form, transfer, and detail | 5 |
| 4 | `redesign-recurring` | Recurring transactions and the rule form | 6 |
| 5 | `redesign-budget` | Budget setup, plan, and the leftover form | 7 |
| 6 | `redesign-goals` | Goals and funds, goal detail, and their forms | 8 |
| 7 | `redesign-debts` | Debts, debt detail, and their forms | 9 |
| 8 | `redesign-ai` | AI quick add and the AI provider settings | 10 |
| 9 | `redesign-notifications` | The notification dialog and sheet, and notification settings | 11 |
| 10 | `redesign-auth` | Sign-in, sign-up, and email verification | 12 |
| 11 | `redesign-dark-cleanup` | Old looks and legacy tokens removed, then the theme choice turned on | AC-6 |

Part 13 is planned after these runs, and part 14 keeps its own spec and approval.

## Standing approval

- **Commits:** on `main`, after the checks, the review, and the acceptance of each run. Nothing is pushed.
- **Paths a later run may change:** `apps/web/src/**`, `apps/web/index.html`, `packages/ui/src/**`, `apps/e2e/tests/**`, `apps/e2e/src/**`, `docs/DESIGN.md`, `docs/decisions/**`, `docs/specs/ui-redesign.md`, `docs/specs/ui-redesign-runs.md`, `AGENTS.md`.
- **A run stops and asks before:** a push or pull request; deleting a file; a new dependency; a change of the API, the shared schemas, or the database; a path outside the list; a run outside the table, or one that has to be split; a change to approved behavior or to the behavior of an earlier run; a question without one recommended answer; a tree with changes, or `main` behind `origin`.
- **Time:** each run passes its first 45-minute stop and asks at the second.
- **Criteria:** the acceptance criteria of later runs are approved without being read first.
- **Screenshots:** one standing script may start the app on the local ports 3100 and 5273 with the local test database, sign up a throwaway account, add sample records, set `data-theme` to view Dark, read the gallery on port 5180, and save pictures to the scratchpad. Ports 3000 and 5173 are left alone.
- **Standing rules:** a drawn figure that has no data stays hidden; a feature that a board leaves out stays; files, routes, and search parameters keep their names; every run runs `format:check`, `lint`, `typecheck`, `test`, `build`, and the browser suite.

## Decisions

| Run | Phase | Question | Chosen (recommended) | Alternatives | Basis |
| --- | --- | --- | --- | --- | --- |
| 1 | clarify | Which runs are automatic | Parts 4 to 12 and a cleanup run; part 13 planned after | Parts 4 to 13; parts 4 to 12 only | User |
| 1 | clarify | Search and the bell until a screen draws its header | A temporary shell row, removed screen by screen | No row | User |
| 1 | clarify | Drawn controls that need no backend | Build those that only filter or show loaded data; hide export, calendar, and remember me | Hide all; build all | User |
| 1 | clarify | Deleting files | Parts 4 to 12 delete and rename nothing; the cleanup run lists unused files and asks | Pre-approve; delete nothing | User |
| 1 | clarify | Command palette on narrow screens | From 768px with its shortcuts; the phone search button opens it | Hide search on a phone; keep 1024px | User |
| 1 | clarify | The badge beside "Nợ" | Hidden until its meaning is defined | Debts due soon; debts due this cycle | User |
| 1 | clarify | The theme control, drawn two ways | Both: three choices in the account menu, two in the sidebar | Menu only; three in both | User |
| 1 | clarify | Screenshot script | Approved for every run, with test data on the local test stack | Gallery only; ask each run | User |
| 1 | clarify | The workspace box while switching is hidden | A label with the real name and initial, no chevron | A menu with switching off; no box | The redesign spec hides switching and keeps real data |
| 1 | clarify | The collapse button | Switches between sidebar and rail; kept on the device | For the visit only; hidden | M-Customize keeps such a choice in the browser |
| 1 | clarify | Old screens from 768px to 1023px | Their phone layout until their own part | Move every screen now | Part by part order of the redesign spec |
| 1 | clarify | Who the palette preview names | Whoever really read the text | The sample words of the board | The product shows no invented fact |
| 1 | implement | Three spec files that the plan missed | Added to run 1; only how they reach the shell changed | Keep the old names; stop | User |
| 1 | implement | Re-approval with the changes of the run in the tree | Set them aside with a temporary stash and restore them | Approve without commit; stop | User |
| 1 | implement | The add button from 768px to 1023px | In the row above the screen, since the old screens have none there | Lose it until each part | What could be done before stays (redesign spec) |
| 1 | verify | The first 45-minute stop of the run | Continued, as approved | Ask | Standing approval |
