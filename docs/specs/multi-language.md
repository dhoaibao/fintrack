# Multi-language display

- Status: implemented
- Opened: 2026-12-11, by run 7. The language choice is shown in the web app and the admin app.
- Program: `multi-language` (b-flow). This file is its decision record; it grants no approval.
- Decision: [ADR-090](../decisions/ADR-090-multi-language.md)

## Goal

FinTrack shows its UI in Vietnamese or English, in the web app, the emails, and the admin app. Vietnamese stays the default, and its text does not change.

## Requirements

- The language is `vi` or `en`, kept on the account. Signed-out screens remember it on the device.
- Someone who never chose sees Vietnamese. The browser language is not read.
- Names the system creates (default categories, the cash wallet, the personal workspace, and the like) are written in the language chosen at sign-up. Existing data is not renamed. (The names of the default categories now follow the reader's language: [ADR-097](../decisions/ADR-097-default-category-language.md).)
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
| Chi | Expense |
| Thu | Income |
| Quỹ khẩn cấp | Emergency fund |
| Hạn mức | Limit |
| Nhịp | Pace |
| Kỳ | Period |
| Phong bì | Envelope |
| Kế hoạch | Plan |
| Tự góp | Auto-contribution |
| Thẻ tín dụng | Credit card |
| Dư nợ | Balance owed |
| Nhà cung cấp AI | AI provider |
| Thứ tự dự phòng | Fallback order |
| Quản trị viên | Admin |
| Người dùng | User |
| Vô hiệu hóa | Disable |
| Kích hoạt lại | Re-enable |
| Cấp quyền quản trị | Grant admin |
| Thu hồi quyền quản trị | Revoke admin |
| Đăng xuất mọi thiết bị | Sign out everywhere |
| FinTrack Quản trị | FinTrack Admin |
| Chuyển ví | Transfer |
| Điều chỉnh số dư | Balance adjustment |
| Cần xác nhận | Needs confirmation |
| Lưu trữ | Archive |
| Tổng tài sản | Total assets |
| Bộ quy tắc | Rules |

## Rules for the later runs

- A name the system writes after sign-up (a budget jar, the emergency goal, the title of a transfer, an adjustment, or a fee) is in the language of the user whose action writes it. The worker uses the workspace owner's language.
- The budget finds a default category by its Vietnamese or its English name.
- An email is in the recipient's account language. Verification and password-reset emails use the language stored at sign-up.
- In English, calendars show English month and weekday names. Numeric dates stay `dd/MM/yyyy`, and a week starts on Monday.
- Quick add reads both syntaxes whatever the language. The units are `k`, `m`, `mil`, `million`, and the existing `tr`. A dot or a comma is a decimal mark only before a unit (`2.5m` and `2,5m` are 2.500.000). In a bare number either one separates thousands (`150.000` and `150,000`).
- A follow-up question of quick add is in the UI language. The AI prompt is told the user's language.
- The admin app follows the admin's account language. Its sign-in screen, on another origin, keeps its own device choice.
- English text can be longer. Each screen run checks the phone width (390px) with the choice mocked open, and run 7 checks it in a browser.

## Follow-ups

Written on 2026-12-11, when the user stopped run 7 and skipped its independent review.

### State of run 7

- Its changes had no independent review.
- Format, lint, type check, unit tests, and build passed before this note was written.
- The full browser suite was stopped after 43 tests, all passing. The three English browser tests passed when their file ran alone.

### Release

Added on 2026-12-11, after the release.

- The release is deployed (confirmed by the user): migration 0028 adds `users.language`, every account that existed before it reads `vi`, and the language choice is visible. A push to `main` deploys only while the repository variable `DEPLOY_ENABLED` is `true`.
- The full browser suite ran to its end locally at `ca9be45`: all 55 tests passed.
- A real Google sign-up and real email delivery work (confirmed by the user).
- A real AI provider read `coffee 2.5m yesterday` with the English prompt: an expense of 2.500.000 ₫ titled "Coffee", dated yesterday, after 10,9 seconds (the user's screenshot, one try).
- Not run: the production smoke test.

### Open items

1. Done on 2026-12-11. In English at 390px, the overview cut the line under a transaction ("Food and drink · Cash · 16:…") and the line under "Spending by category"; both now wrap to two lines.
2. Done on 2026-12-11. The money fields outside quick add did not read `2.5m` or `150,000`; every one of them now does ([ADR-092](../decisions/ADR-092-english-money-in-forms.md)).
3. A toast or a quick-add question already made keeps its language after a switch. Both apps' `index.html` say `lang="vi"` until the app runs.
4. `apps/web/src/ai-providers/copy.ts` still exports Vietnamese-only aliases for older tests; a screen that imported one would show Vietnamese in English.
5. Tests not written: the exact Vietnamese AI prompt; a Vietnamese workspace with a category named like an English default; the admin origin's `get-session` sent with its `Origin`.
6. A wallet update reads the user's language even when it sets no balance.
7. The API's message for a disabled account is Vietnamese only; both apps word the `BANNED_USER` code themselves.
8. `apps/eval` was not updated for the English split words (unused since ADR-030).
9. Commit `6719c4c` alone does not type-check the web; `8d6f30e` completes it. This matters only to a bisect.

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
| 2 | clarify | How do pure text helpers (calendar.ts, lib/date.ts, copy and label helpers) learn the language? | a trailing language parameter defaulting to vi, which run-2 callers pass from useLanguage() | reading languageInEffect() inside (no re-render on a switch); a required parameter (edits existing specs and later-run callers) | Planner, auto-approved |
| 2 | clarify | How does text made outside React (thrown write errors in lib/workspace.ts, quick-add/errors.ts) pick its language? | languageInEffect() from lib/language-in-effect.ts with unchanged exported signatures, as run 1 did for API errors | threading a language argument through every call and its later-run callers | Planner, auto-approved |
| 2 | clarify | Where does the packages/ui components' own text live? | one defineCopy dictionary in packages/ui/src/lib/copy.ts read with useCopy or useLanguage inside each component | a dictionary in each component file (scattered); a label prop at every call site (edits every screen) | Planner, auto-approved |
| 2 | clarify | Which English weekday heads does the calendar show? | Mo Tu We Th Fr Sa Su, Monday first, two letters like T2..CN | M T W T F S S (ambiguous); Mon..Sun (wider than the 28px heads) | Planner, auto-approved |
| 2 | clarify | How are months written in English? | calendar title December 2026, month picker Dec 2026, month grid Jan..Dec, month chip December, short Dec, chart axis Aug, chart tooltip Aug 2026 | numeric 12/2026 (Vietnamese shows a word); full names everywhere (too wide on the month grid) | Planner, auto-approved |
| 2 | clarify | How does the overview header write today's full date in English? | Friday, 11/12/2026, the English weekday with the numeric dd/MM/yyyy date | Friday, December 11, 2026 (breaks the settled numeric-date rule) | Planner, auto-approved |
| 2 | clarify | Sentences that lowercase a month word (tháng 12) in transactions-page and overview figures? | each becomes a dictionary function; Vietnamese keeps the lowercase, English keeps the capital (December) | toLowerCase in both languages (wrong English) | Planner, auto-approved |
| 2 | clarify | What becomes of the exported UNREADABLE_AMOUNT constant of packages/ui? | a Copy with vi and en halves, read by language in money-input, filter-popover, transaction-form-sheet, and the gallery | keep a Vietnamese-only constant; a new hook | Planner, auto-approved |
| 2 | clarify | Quick-add sample sentences and syntax hints (lương 28tr vcb, cf 35k tiền mặt, 35k, 2tr5, 3 củ) in English? | the surrounding sentence is translated, the quoted Vietnamese samples stay until i18n-quick-add-english | English samples now (the parser does not read them yet) | Planner, auto-approved |
| 2 | clarify | Text these screens show that belongs to later runs? | left as is: budget and goals copy helpers used by overview, stored and system-created names, rule-engine questions, overview/visuals.ts colors keyed by Vietnamese category names | translating them here (outside this run) | Planner, auto-approved |
| 2 | clarify | Cross-folder reads of a dictionary converted by another worker step (WALLETS_COPY.add in transaction-form-sheet and rule-form-sheet)? | the transactions step reads its own add-wallet entry, so WALLETS_COPY is read only inside wallets and overview | two worker steps editing the same file | Planner, auto-approved |
| 2 | clarify | How does SameShape hold array length (R1-3)? | defineCopy takes a const type parameter and SameShape maps tuples with -readonly, so a shorter or longer English array is a type error | a runtime length check; leave it deferred | Planner, auto-approved |
| 2 | clarify | How is the 390px phone width checked with the choice mocked open? | English render cases also run at window.innerWidth 390 with FEATURES mocked open, as settings-page.spec.tsx mocks it; the browser check stays in run 7 | a browser run with features.ts flipped (edits a guarded file) | Planner, auto-approved |
| 2 | clarify | Which slow checks does this run need? | neither integration nor e2e: no API change, and the Vietnamese DOM and structure stay byte-identical under unit specs | e2e (8 of the 90 minutes for no structural change); integration (no API change) | Planner, auto-approved |
| 2 | clarify | How do new English tests mock the language? | page specs mock FEATURES.languageChoice true and the session language en like settings-page.spec.tsx; component specs wrap in LanguageProvider en | snapshot tests; editing existing cases | Planner, auto-approved |
| 2 | clarify | Number grouping of counts and amounts in English? | unchanged vi-VN grouping in both languages, as money keeps 8.500.000 ₫ | en-US grouping (two number styles on one screen) | Planner, auto-approved |
| 2 | clarify | New product terms these screens need? | add to the Terms table Chuyển ví Transfer, Điều chỉnh số dư Balance adjustment, Cần xác nhận Needs confirmation, Lưu trữ Archive, Tổng tài sản Total assets, Bộ quy tắc Rules | leave each worker to choose | Planner, auto-approved |
| 2 | clarify | Split this run? | one run of 5 steps, two of them b-worker steps | a split (a hard stop of the program) | Planner, auto-approved |
| 3 | clarify | Split this run? | one run of 6 steps, four of them b-worker steps, one per folder group | a split (a hard stop of the program) | Planner, auto-approved |
| 3 | clarify | How is user-visible text in packages/shared (zod messages, labels, method names) translated? | packages/shared is unchanged: its zod messages are English developer text the web never shows (forms map issue paths to their own text; the API returns them only as ADR-008 details), and method names live in budget/copy.ts | localized zod messages in shared | Planner, auto-approved |
| 3 | clarify | Do in-app notifications store text? | no, they store a typed payload and notifications/copy.ts rowWords writes the words, so they are translated in the web with no API or data change; bucketName and debtName stay as stored | storing a language per notification | Planner, auto-approved |
| 3 | clarify | The S08 setup preview of preset jar names (JAR_DEFAULTS, FIFTY_THIRTY_TWENTY_DEFAULTS)? | left as is for i18n-emails-and-defaults, which writes the stored names in the account language, so the preview keeps matching what the API stores | an English preview now (differs from the stored names) | Planner, auto-approved |
| 3 | clarify | Cross-folder reads of the budget and goals dictionaries? | the budget-and-goals step also updates the overview reads (copy.ts, jars-block, goals-block) and R2-1; the debts step runs after it and passes the language to goals shortMoney | a separate overview step (two steps editing overview/copy.ts) | Planner, auto-approved |
| 3 | clarify | How do these screens' helpers and constants learn the language? | as runs 1 and 2: defineCopy dictionaries read with useCopy; pure helpers take a trailing language defaulting to vi; exported records such as STATUS_LABELS and METHOD_COPY become Copy objects | languageInEffect() inside helpers (no re-render) | Planner, auto-approved |
| 3 | clarify | Short amounts (shortVnd 2,33 tr, shortMoney 15 tr) and decimal seconds in English? | English writes m like overview compactMoney (2,33m, 15m) and keeps the decimal comma (1,2 seconds), as vi-VN grouping stays in both languages | tr in English; en-US decimals (two number styles) | Planner, auto-approved |
| 3 | clarify | Months and days on these screens in English? | numeric MM/yyyy (monthText 01/2027) and dd/MM stay numeric; where Vietnamese writes tháng N in words (Tự góp tháng 12, Lượt phân tích tháng 12) English names the month (December) via lib/date | numeric everywhere; words everywhere | Planner, auto-approved |
| 3 | clarify | Weekday names of recurring schedules in English? | full names Sunday..Saturday in recurring/schedule.ts's own dictionary, the same weekday per date | two-letter heads (meant for 28px calendar cells) | Planner, auto-approved |
| 3 | clarify | Counts in English sentences (3 tháng, 2 khoản nợ)? | dictionary functions pick the singular for 1 (1 month, 3 months), as run 2 did | always plural | Planner, auto-approved |
| 3 | clarify | New product terms these screens need? | add Quỹ khẩn cấp Emergency fund, Hạn mức Limit, Nhịp Pace, Kỳ Period, Phong bì Envelope, Kế hoạch Plan, Tự góp Auto-contribution, Thẻ tín dụng Credit card, Dư nợ Balance owed, Nhà cung cấp AI AI provider, Thứ tự dự phòng Fallback order | each worker chooses | Planner, auto-approved |
| 3 | clarify | R2-1: how does the overview month expense label read in English? | November expenses beside the unchanged November income, editing only that English assertion in overview/english.spec.tsx; other spending prose stays | November expense (reads as one item); rewording every spending phrase | Planner, auto-approved |
| 3 | clarify | R1-4: how does the quick-add fallback join provider names? | ai-providers joinNames takes a trailing language, fallback-copy.ts calls joinNames(names, language), and FALLBACK_COPY drops listLocale | keeping two ListFormat builders | Planner, auto-approved |
| 3 | clarify | Quick-add samples on the AI provider screen (35k, 2tr5, 3 củ, cf 35k momo, Cà phê · MoMo)? | the sentence around them is translated, the quoted samples stay until i18n-quick-add-english, and TEST_SAMPLE sent to the API is unchanged | English samples now (the parser does not read them yet) | Planner, auto-approved |
| 3 | clarify | Product and protocol names (OpenAI-compatible, Anthropic Messages, Google Gemini, Base URL, API key, Model, Email)? | the same text in both halves | translating them | Planner, auto-approved |
| 3 | clarify | Which slow checks does this run need? | neither integration nor e2e: no API, data, or DOM structure change, and the Vietnamese text stays byte-identical under the unit specs | e2e (about 8 of the 90 minutes for no structural change); integration (no API change) | Planner, auto-approved |
| 3 | clarify | How do new English tests mock the language and the phone width? | as run 2: page specs mock FEATURES.languageChoice true and the session language en, at desktop width and window.innerWidth 390, in a new english.spec per folder; no existing case is edited | snapshot tests; a browser run | Planner, auto-approved |
| 3 | clarify | How is Vietnamese without diacritics found? | the sweep searches Vietnamese letters, diacritic-free words (Chi, Thu, Xong, Huy, Luu, Sua, Xoa, Gop, Rut, Han, Ky, No), and literal JSX text and label, title, placeholder, aria-label attributes | diacritics only (missed Xong in run 2) | Planner, auto-approved |
| 4 | clarify | Split this run? | one run of 8 steps, two of them b-worker steps | a split (a hard stop of the program) | Planner, auto-approved |
| 4 | clarify | Where do the system-created names live? | a new packages/shared/src/default-names.ts with Record of Language objects, exported from the index, read by the API and the web | API-only dictionaries (the web lookups would repeat the English names); defineCopy (packages/ui is React) | Planner, auto-approved |
| 4 | clarify | How does a write learn the acting user's language? | UserDirectoryService.languageOf(userId) reads users.language in the service, vi when missing; the wallet controller passes session.user.id to update | controllers pass session.user.language (may be stale, no path for the hook); a workspace language column | Planner, auto-approved |
| 4 | clarify | Language of the defaults of a workspace made later (POST /workspaces, listForUserWithEnsure)? | the language of the user it is made for, read by ensurePersonalWorkspace and create through languageOf | always Vietnamese; a language in the request body (a contract change) | Planner, auto-approved |
| 4 | clarify | Where do the emails take the language from? | verification and reset read users.language with the banned check, else the callback user field, else vi; notification emails use each recipient language via verifiedRecipientsOf, replacing verifiedEmailsOf | the owner language for all; a per-row language | Planner, auto-approved |
| 4 | clarify | What does the API do for an account that holds en while FEATURES.languageChoice is false? | it follows the stored language, English emails and English new names, since the flag only hides the web choice (ADR-090) | a server-side flag that forces Vietnamese (new config, and run 7 would have to undo it) | Planner, auto-approved |
| 4 | clarify | Which worker path needs the owner's language? | none today, so no code: recurring copies rule titles, goal contributions are untitled transfers, and the close job copies bucket names; the rule stays recorded | an owner lookup in the worker with no name to write | Planner, auto-approved |
| 4 | clarify | How does the budget find a default category? | by default key, the stored name equal to the vi or en name; salary is Lương or Salary; DEFAULT_MAPPING_BY_KEY lists category keys | the owner language only (misses mixed workspaces, against the settled rule); case-insensitive (changes Vietnamese behavior) | Planner, auto-approved |
| 4 | clarify | A workspace's own category named exactly like an English default (Salary, Other)? | it counts as that default for the budget mapping, the salary, and the overview colours, as the settled either-name rule says | matching only the workspace owner's language | Planner, auto-approved |
| 4 | clarify | English names of the default categories? | Food and drink (Coffee under it), Transport, Bills, Shopping, Entertainment, Health, Education, Other; Salary, Bonus, Other income, as the icon labels of transactions/copy.ts | Food; Learning | Planner, auto-approved |
| 4 | clarify | English names of the preset jars? | Essentials, Savings, Education, Enjoyment, Financial freedom, Giving; Needs, Wants, Savings and debt repayment, as budget/copy.ts describes the methods | Necessities, Play, Give | Planner, auto-approved |
| 4 | clarify | English of the other system names? | Personal, Cash, Emergency fund, Balance adjustment, Transfer to Savings, and Installment fee · {item} | Move to Savings; Fee · {item} | Planner, auto-approved |
| 4 | clarify | How are the email dictionaries written? | each email file holds a Record of Language to an interface-typed words object, builders take a trailing language defaulting to vi, renderEmail an optional language for html lang and the fallback line | defineCopy (React package); one shared email file | Planner, auto-approved |
| 4 | clarify | English email wording? | Terms table; debt kinds from debts/form-copy.ts, setting names from notifications/copy.ts (Jar over 85% used, Debt due reminders); singular for 1 (1 day left); numeric dates, the Vietnam clock, and 8.500.000 ₫ unchanged | English date and money formats | Planner, auto-approved |
| 4 | clarify | Shape of the shared presets and ADJUSTMENT_TITLE? | JAR_DEFAULTS and FIFTY_THIRTY_TWENTY_DEFAULTS entries carry vi and en names, read by presetBuckets(method, language); ADJUSTMENT_TITLE keeps its Vietnamese value beside ADJUSTMENT_TITLES | renaming ADJUSTMENT_TITLE (edits balance-adjustment.int-spec.ts) | Planner, auto-approved |
| 4 | clarify | Which web lookups change? | visuals.ts colours both names, skips Khác and Other; purchase-form.tsx finds Phí trả góp or Installment fee; setup-screen.tsx previews jars in the language in effect; category-visuals.ts adjustment fallback by language; R1-1 resolved | leaving them | Planner, auto-approved |
| 4 | clarify | BANNED_MESSAGE in auth.ts? | unchanged, as Better Auth takes one static string and the web and admin apps show their own text for the BANNED_USER code | a per-language message hook | Planner, auto-approved |
| 4 | clarify | Which slow checks does this run need? | integration once (about 1 minute), no e2e: Vietnamese flows and DOM are unchanged | e2e (about 8 of the 90 minutes for no Vietnamese change) | Planner, auto-approved |
| 4 | clarify | How are the English paths tested? | new english-account.int-spec.ts, cases added to notifications and budget-automation int-specs, optional language in signUpAndSignIn, English cases in email unit specs and web english specs; no existing assertion edited | snapshots; editing Vietnamese cases | Planner, auto-approved |
| 5 | clarify | Split this run? | one run of 7 steps, one of them a b-worker step | a split (a hard stop of the program) | Planner, auto-approved |
| 5 | clarify | Does quick add need its own money path? | a new parseQuickMoney in money.ts: parseVnMoney when it reads, else the English forms; parseVnMoney and forms outside quick add unchanged | extending parseVnMoney (money.spec.ts asserts 150,000 and 1,250,000 give null; every form would change) | Planner, auto-approved |
| 5 | clarify | How do the new units avoid changing a Vietnamese item that reads an amount today? | the rule engine reads amounts with parseVnMoney first, as today, and only when no run of free words reads does it read again with parseQuickMoney | one pass with all units (vải 2m 150k, gạch 5m2 300k, vải 1,5m 200k would lose their amount) | Planner, auto-approved |
| 5 | clarify | How are m, mil and million written? | m right after the number (2m, 2.5m, 2,5m); mil and million also after a space; no digits after a new unit; decimals as tr | m after a space (cf 1500 M is asserted to give no amount); 2m5 like 2tr5 (5m2 is square metres) | Planner, auto-approved |
| 5 | clarify | How is comma grouping read? | a bare number of 1 to 3 digits then groups of ,ddd (150,000, 1,500,000), only in parseQuickMoney; a number with a comma and no unit counts as unitless for the later-word doubt, like 35.000 | any comma digit run (1,5 would be ambiguous) | Planner, auto-approved |
| 5 | clarify | Which English date words, and how? | today and yesterday as whole words in any case, beside hôm nay and hôm qua with the same rule (yesterday alone means the day before); a one-word phrase takes one word | also tomorrow, tdy, yday or weekdays (not settled) | Planner, auto-approved |
| 5 | clarify | Which English split words? | split N (2 to 100) is read like chia N; a part that is only split N or split N people joins the item before it as in ADR-029, and people stays in the title like người | joining split N ways (like chia 3 lần); dropping people | Planner, auto-approved |
| 5 | clarify | How is the split question worded? | in the language given to the rule engine, default vi, quoting the typed keyword lowercased; vi unchanged; en What does “split 4” mean? with My share and Whole bill | always quoting chia; picking the language by the typed keyword | Planner, auto-approved |
| 5 | clarify | How does the rule engine learn the language? | optional RuleContext.language, default vi; the API reads UserDirectoryService.languageOf(userId), the command palette passes useLanguage() | a required parameter (edits existing calls and tests); session.user.language (may be stale) | Planner, auto-approved |
| 5 | clarify | How is the AI prompt told the language? | optional ParseContext.language picks the system prompt: vi byte-identical; en allows English notes, adds 2.5m, 2,5m, 150,000 examples, asks in English; user JSON keeps its keys | a language key in the user JSON (int-spec asserts keys); one prompt for both | Planner, auto-approved |
| 5 | clarify | The connection test prompt? | unchanged, the vi default with TEST_SAMPLE cf 35k momo | the profile owner's language (no settled need, more reads) | Planner, auto-approved |
| 5 | clarify | The amount field on a quick-add item card? | it reads parseQuickMoney like the sentence, its English hint says 35k or 2.5m; other forms stay on parseVnMoney | parseVnMoney in the card (2.5m read in the sentence, refused in its card); parseQuickMoney in every form | Planner, auto-approved |
| 5 | clarify | Which English samples replace the Vietnamese ones? | chips salary 28m vcb, fuel 80k, electricity 1.25m yesterday; placeholder coffee 35k cash, grab 52k momo; rule samples 35k, 2.5m, 150,000; AI provider example coffee 35k momo as Coffee · MoMo; Vietnamese unchanged | keeping Vietnamese | Planner, auto-approved |
| 5 | clarify | Goal and debt amount placeholders, whose forms read parseVnMoney? | For example: 1500k, which those forms read | 1.5m (those forms refuse it); 1.500.000 (shows no shorthand) | Planner, auto-approved |
| 5 | clarify | English text that already reads in both syntaxes and is asserted? | unchanged: Try: cf 35k momo (transactions/english.spec.tsx), Could not read the amount. Try “35k”. (packages/ui english.spec.tsx), and TEST_SAMPLE | rewording them (edits existing assertions) | Planner, auto-approved |
| 5 | clarify | Vietnamese inputs whose reading changes, as the settled rule decides? | accepted, named in ADR-091: an item with no amount today holding Nm, N mil, N million or 150,000 now reads it (vải 2m gives 2.000.000); today, yesterday, split N are read (cf today 30k gives merchant cf) | asking the user (the settled rule names these) | Planner, auto-approved |
| 5 | clarify | Where is the deviation recorded? | a new ADR-091 covering phase-2 spec sections 3 and 4, ADR-005, ADR-028 and ADR-029 for English, plus run 5 rows in docs/specs/multi-language.md | editing the implemented phase-2 spec | Planner, auto-approved |
| 5 | clarify | Which slow checks does this run need? | integration once (about 1 minute), no e2e: the Vietnamese DOM and flows are unchanged and run 7 browser-tests English | e2e (about 8 of the 90 minutes for no Vietnamese change) | Planner, auto-approved |
| 5 | clarify | A stored question after a language switch? | a parse keeps its question in the language of the parse, as stored names do | rewording stored questions when shown | Planner, auto-approved |
| 6 | clarify | Split this run? | one run of 6 steps, no b-worker steps (about 1.000 lines of admin source, cheaper than a child's reload) | a split (a hard stop of the program); worker steps per folder | Planner, auto-approved |
| 6 | clarify | How does the admin app learn the account language? | its auth client declares the user field language with inferAdditionalFields as the web does, read from get-session, which ADR-089 serves to the admin origin | a new field on the admin API (an API change); a device-only language | Planner, auto-approved |
| 6 | clarify | Where does a signed-in admin change the language? | not in the admin app; the header keeps theme and sign out, and the web Settings change it, as the admin origin is refused update-user | serving update-user to it (widens ADR-089 trust); a header device override (breaks the settled rule) | Planner, auto-approved |
| 6 | clarify | Where is the sign-in screen's choice? | the S09 control Tiếng Việt and English, labelled Ngôn ngữ or Language, centered at the end of the sign-in column, kept in fintrack.language on the admin origin, while the admin flag is open | on Not an admin too (the account wins there); in the header | Planner, auto-approved |
| 6 | clarify | Does the admin sign-in send or change a language? | no; email sign-in takes no language and records nothing, and the admin app has no sign-up | writing the device choice to the account at sign-in (update-user is refused there) | Planner, auto-approved |
| 6 | clarify | Does the device keep the account language while signed in? | yes, as the web does, so the sign-in screen after a sign-out stays in the admin's language | the device holds only what the sign-in screen chose | Planner, auto-approved |
| 6 | clarify | Which flag hides it? | a new apps/admin/src/lib/features.ts, languageChoice false; closed, the admin app is Vietnamese whatever account and device hold; run 7 opens it beside the web flag | importing the web flag (cross-app); a flag in packages/shared (changes web and shared) | Planner, auto-approved |
| 6 | clarify | How is the admin text written? | defineCopy dictionaries in auth/copy.ts, shell/copy.ts and users/copy.ts read with useCopy; pure helpers (refusalOf, mapAuthErrorMessage) take a trailing language defaulting to vi, as runs 2 and 3 | one app-wide file; a translation library | Planner, auto-approved |
| 6 | clarify | How are API refusals worded? | ApiRequestError keeps its signature and words by languageInEffect(), as run 1 in the web; OTHER_ERROR_MESSAGE and RULE_MESSAGES keep their Vietnamese values beside API_ERROR_COPY | wording by code at render (rewrites api.ts and api.spec.ts); renamed exports | Planner, auto-approved |
| 6 | clarify | A sign-in failure on screen when the device choice changes? | the screen keeps the error, not its words, and words it at render in the language in effect, so a switch rewords it | keeping the worded string as the web does (the run 1 R1-2 defect) | Planner, auto-approved |
| 6 | clarify | Dates, counts and stored text in English? | formatDate stays dd/mm/yyyy in Asia/Ho_Chi_Minh, counts unchanged; names, emails and disable reasons as stored; Email, Google and the dash the same in both halves | English date formats; translating stored text | Planner, auto-approved |
| 6 | clarify | The audit log? | nothing to translate: no admin screen shows it and it stores ids and action codes only (admin-users.service.ts:143) | an audit screen or worded audit rows | Planner, auto-approved |
| 6 | clarify | The page title and lang attribute? | the language hook sets html lang and document.title (FinTrack Quản trị or FinTrack Admin); index.html is unchanged, so the first paint stays Vietnamese | an index.html script (CSP-hashed); a Vietnamese title in English | Planner, auto-approved |
| 6 | clarify | New product terms the admin app needs? | add Quản trị viên Admin, Người dùng User, Vô hiệu hóa Disable, Kích hoạt lại Re-enable, Cấp quyền quản trị Grant admin, Thu hồi quyền quản trị Revoke admin, Đăng xuất mọi thiết bị Sign out everywhere; app FinTrack Admin | each string left to the implementer | Planner, auto-approved |
| 6 | clarify | Which slow checks does this run need? | integration once for one new admin-auth case (get-session from the admin origin answers language en; update-user stays 403); no e2e, the Vietnamese DOM is unchanged | e2e (about 8 of 90 minutes); no integration (the one server fact unproven) | Planner, auto-approved |
| 6 | clarify | How are the English paths tested? | new apps/admin/src/english.spec.tsx mocking the admin flag open and session language en via an optional setSession language, at desktop width and innerWidth 390, plus lib/language.spec.ts; no existing case edited | snapshots; editing Vietnamese cases | Planner, auto-approved |
| 6 | clarify | Is a deviation recorded? | no new ADR: ADR-090 already names the admin app and the Vietnamese copy of the admin-portal spec stays byte-identical; run 6 rows go in docs/specs/multi-language.md and one S11 sentence in docs/DESIGN.md | a new ADR; editing the admin-portal spec copy table | Planner, auto-approved |
| 7 | clarify | Split this run? | one run of 8 steps, S-3 and S-5 as b-worker steps | a split (a hard stop of the program) | Planner, auto-approved |
| 7 | clarify | How is the choice opened? | set FEATURES.languageChoice true in the features.ts of apps/web and apps/admin and keep both flags | removing the flags and their branches (edits about 15 specs that mock them) | Planner, auto-approved |
| 7 | clarify | Which existing test assertions change when the flags open? | none; with both flags aliased open in a scratchpad vitest config, the web suite (1300 cases) and the admin suite (60 cases) pass unedited | editing specs that assume a closed flag (none found) | Planner, auto-approved |
| 7 | clarify | run1 R1-2: an error on screen keeps the old language after a switch? | fix; the five web auth screens keep the failure and the missing fields, not their words, and word them at render, as the admin sign-in does since run 6 | leave it (mixed language beside the choice); remount on a switch (loses typed input) | Planner, auto-approved |
| 7 | clarify | run1 R1-4: a delay after a signed-in choice? | no code; the browser test asserts that Settings changes language within Playwright's default wait and holds over a reload | preferring the device over the account until the session is reread (breaks the account-wins rule) | Planner, auto-approved |
| 7 | clarify | run2 R1-4 and run4 R1-2? | closed; run2 R1-4 was done in run 3 (joinNames), and run4 R1-2 ends with the open choice, shown by the browser test on the budget setup preview | more code for either | Planner, auto-approved |
| 7 | clarify | run3 R1-1: Vietnamese-only aliases in ai-providers/copy.ts? | reject; only provider-form.spec.tsx and ai-providers-page.spec.tsx import them and no screen does, so moving them edits two existing specs for no visible change | renaming or moving them | Planner, auto-approved |
| 7 | clarify | run3 R1-2: the comma splice of the English goal suggestion? | fix; the English toReach starts with but, giving Auto-contribution is off, but {needed}/month is needed to reach {target} by {month}.; Vietnamese unchanged | a semicolon; two sentences that start with a number | Planner, auto-approved |
| 7 | clarify | run4 R1-1 and R1-3? | reject both; R1-1 is correct and costs one select by id, R1-3 is an optional test of a settled rule with no visible effect | changing the wallet update; the integration case (adds the integration run) | Planner, auto-approved |
| 7 | clarify | run5 R1-1 and R1-2? | fix R1-1 with one ADR-091 sentence and a rule-engine-english.spec.ts case where xăng 1500 today reads 1500; reject R1-2, the Vietnamese prompt is not touched | an exact-prompt test now | Planner, auto-approved |
| 7 | clarify | run6 R1-1, R1-2 and R1-5? | fix R1-1 with new admin english.spec cases and R1-5 in DESIGN.md; reject R1-2, the browser test reads an English account's language through the real admin origin | tightening admin-auth.int-spec.ts (adds integration) | Planner, auto-approved |
| 7 | clarify | How does the browser judge English fit? | each route of theme.spec.ts plus /wallets, at 1440 and 390px, with a budget, a goal and a debt made through the API: main visible, html lang en, and scrollWidth minus clientWidth is 0 | screenshots (no English baseline); per-element box checks (slow, flaky) | Planner, auto-approved |
| 7 | clarify | What if a route overflows in English? | shorten that English text in its dictionary and rerun the new spec; a fix that needs a layout change or a Vietnamese change stops the run | layout changes inside this run | Planner, auto-approved |
| 7 | clarify | Where does the English journey live? | a new apps/e2e/tests/english.spec.ts with its own English sign-up and admin steps; sign-up.ts and every existing test file unchanged | a language parameter in sign-up.ts (edits a helper of every test) | Planner, auto-approved |
| 7 | clarify | Which slow checks does this run need? | the new e2e file alone while it is written, then the full e2e suite once; no integration (no API change) and no smoke test (no image, compose or index.html change) | integration; the smoke test | Planner, auto-approved |
| 7 | clarify | Which docs change, and how? | AGENTS.md purpose sentence, DESIGN.md line 3 and the S11 control wording, one note under the admin-portal copy line, an added line in ADR-090 and ADR-091, multi-language.md Status implemented with run 7 rows; nothing removed | rewriting earlier text | Planner, auto-approved |
| 7 | clarify | Is a new ADR needed? | no; opening the choice is what ADR-090 planned, and ADR-090 and ADR-091 gain a line in place as docs/decisions/README.md allows | a new ADR | Planner, auto-approved |
| 7 | clarify | The first paint of index.html, which holds lang vi? | unchanged in both apps; the language hook sets html lang once the app runs, as run 6 chose for the admin app | a script in index.html (CSP-hashed, outside this run) | Planner, auto-approved |
