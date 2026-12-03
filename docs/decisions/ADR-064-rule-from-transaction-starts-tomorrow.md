# ADR-064: A rule made from a transaction starts tomorrow

- Status: Accepted
- Date: 2026-12-04
- Supersedes: in [ADR-062](ADR-062-redesign-tx-menu-categories.md#the-filled-forms), that the rule made from a transaction starts today

## Context

A rule's first date can be its start date. "Tạo lịch định kỳ" on a transaction of today, started today, made the creation job record that transaction a second time on the same day. The review of run 2 of the [backend parts of the redesign](../specs/ui-redesign-backend.md) raised it, and on 2026-12-04 the user chose to fix it in run 3.

## Decision

- The rule form opened from a transaction starts on the day after the workspace's today. The day of the month stays that of the transaction.
- The form of the recurring page still starts today, and the API takes today as before.
- The user can change the date before saving.

### Rejected

- **Keeping today:** the user would have to move the date to avoid a second record.
- **An API rule that refuses today:** a rule written by hand may well be due today.

## Consequences

- A transaction of an earlier day, whose day of the month is today, gets its first repeat next month, not today.
