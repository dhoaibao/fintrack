# Multi-language display

- Status: draft
- Program: `multi-language` (b-flow). This file is its decision record; it grants no approval.
- Decision: [ADR-090](../decisions/ADR-090-multi-language.md)

## Goal

FinTrack shows its UI in Vietnamese or English, in the web app, the emails, and the admin app. Vietnamese stays the default, and its text does not change.

## Requirements

- The language is `vi` or `en`, kept on the account. Signed-out screens remember it on the device.
- Someone who never chose sees Vietnamese. The browser language is not read.
- Names the system creates (default categories, the cash wallet, the personal workspace, and the like) are written in the language chosen at sign-up. Existing data is not renamed.
- Money and dates keep `8.500.000 ₫` and `25/12/2026` in both languages.
- Quick add understands English syntax as well as Vietnamese.
- The choice stays hidden (`FEATURES.languageChoice`) until the last run, so that no one meets a half-translated app.

## Acceptance criteria

- AC-1: an account keeps `vi` or `en`, and no other value; existing accounts read `vi`.
- AC-2: with English chosen, every screen of the web and admin apps and every email is in English.
- AC-3: with Vietnamese chosen, or nothing chosen, the text is the same as before this program.
- AC-4: a new English account gets English default names, and the budget works with them.
- AC-5: quick add reads an English sentence as it reads the Vietnamese one.

Each run has its own detailed criteria in its run folder.

## Out of scope

- Reading the browser language.
- Renaming data that exists.
- Another money or date format.
- A third language.

## Runs

| Run | Slug | Covers |
| --- | --- | --- |
| 1 | `i18n-foundation` | The language on the account and at sign-up, the choice in Settings and on the signed-out screens, the app shell, the auth screens, the settings and account pages, and the web's API error messages |
| 2 | `i18n-ledger-screens` | Transactions, wallets, overview, the quick-add UI, the `packages/ui` components, and the web's date labels |
| 3 | `i18n-planning-screens` | Budget, goals, debts, recurring, notifications, and the AI provider screens |
| 4 | `i18n-emails-and-defaults` | Emails, system-created names, and the budget's lookups by name |
| 5 | `i18n-quick-add-english` | English syntax in the rule engine, and the AI parsing prompt |
| 6 | `i18n-admin` | The admin app |
| 7 | `i18n-open-english` | Open the choice, browser-test an English journey, and mark this record `implemented` |

## Standing approval

- Date: 2026-12-11, given by the user for run 1 and the six later runs.
- Consent: commit yes, on the current branch (`main`). No push and no pull request.
- Later runs are approved on their recommended choices, with nobody reading their criteria first.
- Envelope: `apps/web/src/**`, `apps/web/index.html`, `apps/admin/src/**`, `apps/admin/index.html`, `apps/api/src/**`, `apps/api/drizzle/**`, `apps/api/test/**`, `apps/e2e/tests/**`, `apps/e2e/src/**`, `packages/shared/src/**`, `packages/ui/src/**`, `docs/specs/**`, `docs/decisions/**`, `docs/DESIGN.md`, `docs/README.md`, `AGENTS.md`, the `package.json` of `apps/web`, `apps/admin`, `apps/api`, `packages/shared`, and `packages/ui`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`.
- Hard stops: a push or pull request; a path outside the envelope; a run not listed above, or a later run that needs a split; a change to an approved criterion or to an earlier run's behavior; a question with no single recommended option; a dirty or diverged tree; the 90-minute time stop; and every stop of an ordinary run.

## Terms

Use these English terms for the product's Vietnamese ones.

| Vietnamese | English |
| --- | --- |
| Ví | Wallet |
| Giao dịch | Transaction |
| Danh mục | Category |
| Ngân sách | Budget |
| Lọ | Jar |
| Mục tiêu | Goal |
| Nợ | Debt |
| Trả sau | Pay later |
| Định kỳ | Recurring |
| Không gian | Workspace |
| Tổng quan | Overview |
| Nhập nhanh | Quick add |
| Thông báo | Notifications |
| Cài đặt | Settings |
| Tài khoản | Account |
| Tiền mặt | Cash |
| Cá nhân | Personal |

## Rules for the later runs

- A name the system writes after sign-up (a budget jar, the emergency goal, the title of a transfer, an adjustment, or a fee) is in the language of the user whose action writes it. The worker uses the workspace owner's language.
- The budget finds a default category by its Vietnamese or its English name.
- An email is in the recipient's account language. Verification and password-reset emails use the language stored at sign-up.
- In English, calendars show English month and weekday names. Numeric dates stay `dd/MM/yyyy`, and a week starts on Monday.
- Quick add reads both syntaxes whatever the language. The units are `k`, `m`, `mil`, `million`, and the existing `tr`. A dot or a comma is a decimal mark only before a unit (`2.5m` and `2,5m` are 2.500.000). In a bare number either one separates thousands (`150.000` and `150,000`).
- A follow-up question of quick add is in the UI language. The AI prompt is told the user's language.
- The admin app follows the admin's account language. Its sign-in screen, on another origin, keeps its own device choice.
- English text can be longer. Each screen run checks the phone width (390px) with the choice mocked open, and run 7 checks it in a browser.

## Decisions

| Run | Phase | Question | Chosen (recommended) | Alternatives | Basis |
| --- | --- | --- | --- | --- | --- |
| 1 | clarify | Which surfaces? | Web app, emails, admin app | Web app and emails; web app only | User |
| 1 | clarify | Where is the choice kept? | On the account; signed-out screens on the device | Device only | User |
| 1 | clarify | Names the system creates? | In the language chosen at sign-up | Translate when shown; keep Vietnamese | User |
| 1 | clarify | Quick add in English? | In this program | Later | User |
| 1 | clarify | Money and dates in English? | The Vietnamese format | The English format | User |
| 1 | clarify | Someone who never chose? | Vietnamese | Follow the browser | User |
| 1 | approval | Translation mechanism? | Hand-written typed dictionaries | i18next; Lingui; Paraglide | User, on the planner's advice |
| 1 | approval | Where does the account language live? | The Better Auth user field `language` (`users.language`) | Our own route; a preferences table | User, on the planner's advice |
| 1 | approval | How is a half-translated app kept from users? | `FEATURES.languageChoice` stays `false` until run 7 | Open after run 4 | User, on the planner's advice |
| 1 | approval | How does the choice look? | A segmented control, "Tiếng Việt" and "English" | A link to the other language | User, on the planner's advice |
| 1 | approval | The terms and the rules above? | As written | None asked | User |
