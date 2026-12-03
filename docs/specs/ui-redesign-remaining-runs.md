# UI redesign: what is left

Status: draft

A note for later, written on 2026-12-03 at commit `714bf9d`. It records what is left of the [UI redesign](ui-redesign.md): three of its [automatic runs](ui-redesign-runs.md), then parts 13 and 14. It approves nothing: each run still needs its plan approved.

## Goal

First finish the redesign program: one set of looks and tokens, the deferred issues fixed, and the choice of a Light or Dark theme open (AC-6 of the redesign). Then build the parts that have no backend (part 13) and their backend (part 14).

## Where it stands

- Runs 1 to 10 are committed on `main`; they built parts 3 to 12.
- Three runs are left. On 2026-12-03 the user chose to split the cleanup run into these three.
- Run 11 is planned and **not approved**. Its spec and plan are in `.b-agentic/runs/20261203-redesign-dark-cleanup/`, which is local and not in git. No source file has changed for it.

| Run | Slug | What | State |
| --- | --- | --- | --- |
| 11 | `redesign-dark-cleanup` | Remove the old looks and legacy tokens | Planned, waits for approval |
| 12 | `redesign-followups` | Fix the deferred issues | Not planned |
| 13 | `redesign-theme-choice` | Open the theme choice | Not planned |
| Part 13 | - | Screens without a backend, hidden behind flags | Not planned; more than one run |
| Part 14 | - | The backend of part 13 | Needs its own spec first |

## The user's decisions of 2026-12-03

1. Three runs, with the theme last, so that its Dark checks cover the fixed screens.
2. Run 11 may delete these six files: `apps/web/src/pages/coming-soon-page.tsx`, `apps/web/src/settings/settings-nav.tsx`, `apps/web/src/debts/debt-overlay.tsx`, `packages/ui/src/components/sheet.tsx`, `packages/ui/src/components/sheet.spec.tsx`, `packages/ui/src/components/redesign-scope.tsx`. Any other deletion asks again.
3. Run 13 sets `data-theme` before the first paint with an inline script in `apps/web/index.html`. The draft [deployment spec](phase-2-first-deployment.md) sets `default-src 'self'`, which will need the hash of that script.

## How to continue

1. Run `/b-flow resume`. It still asks for the approval of run 11, and for whether runs 12 and 13 start by themselves.
2. A run that may commit starts on a clean tree, so commit or remove this file first.
3. If `main` has moved past `714bf9d`, check the spec of run 11 against the code again before approving.

While run 11 is unfinished, a new run cannot start until it is resumed or left.

## Run 11: remove the old looks

Size at planning: 36 source files use legacy color, shadow, or type tokens, 27 components of `packages/ui` have an old and a new look, about 30 app files wrap screens in `RedesignScope`, and 24 spec files assert old classes. About 100 files change.

Steps:

1. Record the decisions in [ui-redesign-runs.md](ui-redesign-runs.md), with rows for runs 12 and 13.
2. `packages/ui`: every component draws only the new look; the toasts too.
3. Specs of `packages/ui`: drop the cases of the old look, keep the behavior cases, fix the flaky toast tests.
4. `apps/web`: remove the unused shell row and the old ground and padding of `app-shell.tsx`; new placeholders for the session wait of `require-session.tsx`; one look for `GoalsSectionSwitch`; remove `SelectField` and `AmountField` of `goals/fields.tsx`, the two unused add strings of `budget/copy.ts`, and a stale comment in `pages/transactions-page.tsx`.
5. The gallery shows one look, in the theme of its switch. Keep the ids `foundations-light` and `foundations-dark`.
6. Delete the six files; move the two toast cases over a sheet to `BottomSheet`.
7. `theme.css`, `styles.css`, and `cn.ts` lose the legacy tokens, `shadow-nav` and `shadow-fab` included; `html` takes `bg` and `text`. A test in `tokens.spec.ts` fails on a legacy name or a default Tailwind radius.
8. Web unit tests.
9. `docs/DESIGN.md` loses what describes screens not yet redesigned; ADR-057; the status lines of ADR-043 and ADR-044; `AGENTS.md`.

`chart-1` to `chart-7` and `chart-other` stay, as series colors the same in both themes: redesigned bars use them and no board gives a Dark value.

## Run 12: deferred issues

Line numbers are those of `714bf9d`.

| From | Issue |
| --- | --- |
| Overview | The wide cards "Ngân sách còn lại" and "Nợ còn lại" hide when the overview read fails. **Ask first:** it changes a recorded decision |
| Overview | On a phone the placeholder of the total is out of the loaded order; no wallet placeholders while the workspace is read |
| Transactions | Holding the add button no longer opens quick add on `/transactions` from 768 to 1023px |
| Transactions | The "Lọc" popover touches the window edge at 1440px |
| Recurring | A rule with a title no longer says its category; ADR-050 overstates the empty monthly day and a form case is missing |
| Recurring, debts | The shared overlay helpers live in a feature file; the notice style is defined twice |
| Goals | The switch of a goal card lost its 44px touch area from 768 to 1023px |
| Goals, AI | A trailing slash is handled differently between sub-pages (`app-shell.tsx:237`) |
| Goals | Turning the contribution segment can swap the picked wallet. **Ask first:** it changes the form of that run |
| Debts | Typing 0 as the extra amount shows the unreadable-amount error; the money field needs a zero option |
| Debts | "Hết nợ Chưa tính được" for a plan that never ends |
| Debts | The money field of "add limit" shows a minus sign (older than the redesign) |
| AI | The quick add sheet on a phone lost its accessible description |
| Notifications | A resize across 768px with the list open mixes two looks of its end link |
| Auth | `useIsMobileViewport` lives in the transactions module; the record of run 10 names another hook |
| Auth | The alert role of the sign-in callout also holds the resend button |

Deferred further, or rejected, at planning: `budget-figures.ts` repeats shared helpers; the budget page keeps its state across a workspace change (part 13, which adds switching); each tooltip has its own provider; breakpoints between 767 and 768px; a text variant of `Button`.

Left by the runs of parts 1 and 2 and **not classified yet**; check each against the code, as run 11 may remove some:

- `AGENTS.md` and `DESIGN.md` may still say "non-negotiable rules" after the headings changed.
- The theme test finds CSS blocks by exact text; `tokens.spec` misses `rgb(` after an underscore.
- The gallery links no icon (a 404 for `/favicon.ico`), and `DESIGN.md` gives its command without the build it needs.
- The unreadable-amount message repeats the string of the money field; clearing an open filter from outside keeps unreadable amount text.
- A phone touch area measured 42px against the 44px claimed; the 15px plus icon and the 280px select popover were not checked against the boards.
- No unit test moves the tabs by arrow keys; a segmented control turned uncontrolled shows the last pressed segment; the margin of a sign comes from the first class of the old amount sizes.

## Run 13: open the theme choice

- `FEATURES.themeChoice` becomes true. The control has three choices in the account menu and two in the sidebar.
- `data-theme` is set before the first paint (decision 3).
- First look again at the setting row inside the account menu: its place in the ARIA tree, and what the pointer does to the focus ([ADR-047](../decisions/ADR-047-redesign-app-shell.md)).
- Browser tests in Dark.
- As the last run, it sets [ui-redesign-runs.md](ui-redesign-runs.md) to `implemented`.

## Rules for all three

The standing approval, paths, stops, and checks are in [ui-redesign-runs.md](ui-redesign-runs.md#standing-approval). Nothing is pushed without the user's word.

## Part 13: screens without a backend

[ui-redesign.md](ui-redesign.md#parts-in-order) sets the rules: the UI is built and hidden behind a flag, no figure is invented, the API, shared schemas, and database do not change, and nothing of the part can be reached in the product until part 14 gives it a backend (AC-5 there). Eleven items need more than one run ([ADR-047](../decisions/ADR-047-redesign-app-shell.md)), and planning needs the user. The only flag of this kind so far is `FEATURES.walletManagement` in `apps/web/src/lib/features.ts`.

The boards are not in the repository. They are on the user's design canvas, the artifact [FinTrack — UI từ code](https://claude.ai/code/artifact/f56fb120-a2b3-4a26-863f-cc026ddb7132) (private to its owner; version `1796204944-4fef` on 2026-12-03):

- A screen or modal board is `project/<board>-Desktop.dc.html` or `-Mobile.dc.html`, each also with `-Dark`. The foundation boards (`FND-…`), `Main`, and `S01b-Suggestions` have no size in their names.
- Its pages are screens and modals in Light (01, 02) and Dark (05, 06), foundations (04), and proposals (03). Page 03 is outdated; ignore it.
- Boards are a reference with sample figures. Each part still brings its values and rules into the repository, which stays the source of design ([ADR-043](../decisions/ADR-043-ui-redesign-foundations.md)).

"Backend needed" below is what the developer notes of the canvas (FND-00) list for part 14.

| Item | Where, and its boards | Backend needed (part 14) |
| --- | --- | --- |
| Cash-flow chart of 3, 6, or 12 months | Overview; it replaces the chart of total assets | Income and spending totals by month, the current month up to today |
| Monthly change of the total assets and of each wallet | Overview, wallet cards | The change of the total against the same day last month, from daily balances or computed back from transactions; each wallet's sum since day 1, transfers included |
| Trend lines of the four figure cards | Overview | Six points each for income, spending, budget left, and debt |
| Spending by category against last month | Overview, and its remark | The same period of last month; the `category_up` suggestion uses the same figures |
| Wallet management with balance adjustment | `S08-Wallets`, `M-WalletForm`, `M-WalletArchive` | Create, edit, and archive wallets; color, last four digits, counted in total assets, archive date, order; a balance adjustment that is neither income nor spending. The archive dialog also pauses the recurring rules of the wallet |
| Forgot password and new password | `Auth-Forgot`, `Auth-ForgotSent`, `Auth-Reset` | Send the reset mail; a 30-minute token; end the other sessions |
| Custom categories | "Tạo danh mục mới" in the category picker | A user's own categories with icon and color |
| Duplicate a transaction, and make a recurring rule from one | The row menu of a transaction | A duplicate call; a rule made from a transaction |
| Create and switch workspaces | The workspace box of the sidebar | More than one workspace, with member rights; the notes allow a later phase |
| Getting-started card of a new account | `S01-OverviewNew` | The state of four first steps |
| Email lock of an unverified address | Notification settings, with a resend button | The verification state at these settings |

Also for part 13:

- `M-WalletForm` offers a wallet type "Tiết kiệm", which the product does not have: its types are `cash`, `bank`, `ewallet`, and `credit` (`packages/shared/src/schemas/wallet.ts`). Settle it when planning.
- The budget page keeps its setup and write state across a workspace change (deferred by the budget run); fix it when switching is built.

Drawn, not built, and in no part; decide while planning: export, "Lịch", "Chi tiết", "Ghi nhớ đăng nhập", the eye in a password field, the drag handles of "Tùy chỉnh", the badge beside "Nợ" (its meaning is not defined), and selecting several transactions.

## Part 14: the backend of part 13

- It builds the API, shared schemas, and database that part 13 needs, as the last column above lists.
- It gets its own detailed spec and approval before any code.
- Each item is turned on only once it shows real data.
- The project rules hold: money is `bigint` VND, every business query is scoped by `workspace_id`, and a departure from a spec or ADR gets a new ADR.
- Password reset, member rights, and balance adjustments touch authentication, permissions, and data integrity, so their runs need independent review.

## Acceptance criteria

Drafted for run 11. Runs 12 and 13 and parts 13 and 14 get theirs when planned.

- **AC-1:** No UI or web source outside specs names a legacy token or a default Tailwind radius, and `theme.css` has one `:root` block.
- **AC-2:** The shared components draw the new look without a wrapper, and their behavior cases pass.
- **AC-3:** Toasts take the new look, with the same place, timing, words, and actions.
- **AC-4:** Every route keeps its header, ground, padding, and controls at 1440, 1024, and 390px; the session wait shows new placeholders.
- **AC-5:** The theme choice stays closed and nothing sets `data-theme`.
- **AC-6:** The browser suite passes with its specs unchanged.
- **AC-7:** Screens look as after run 10, and toasts match the boards, in Light and Dark.
- **AC-8:** The six files are gone, nothing imports them, and nothing else is deleted or renamed.
- **AC-9:** `DESIGN.md`, ADR-057, `AGENTS.md`, and the record describe one set of tokens and components.

## Out of scope

- `og-image.png`, which comes with deployment, and the canvas page of earlier proposals ([ui-redesign.md](ui-redesign.md#out-of-scope)).
- Any change of the API, shared schemas, or database before part 14.
