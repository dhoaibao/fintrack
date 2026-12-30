<!-- b-init-managed:start -->
# Docs

## What needs no doc

How the system works is in code and tests, why a line is unusual is in a comment, why a change was made is in the commit body, and rules, boundaries, and checks are in [`AGENTS.md`](../AGENTS.md). Write a doc only for what those cannot hold.

## Doc types

### Decisions: [`decisions/`](decisions/)

- **When:** a choice that is hard to reverse and that a comment or commit body cannot explain.
- **Naming:** `ADR-NNN-<kebab-title>.md`, a 3-digit number that is never reused. The title states the decision.
- **Template:** Status / Date / Supersedes, Context, Decision, Consequences (what must stay true, when to revisit), Rejected (one line per alternative with its reason).
- **Rules:** at most about 300 words, more only when a security or data decision needs it. Leave out implementation detail, changed-file lists, test results, how-to steps, and open work. Refine an ADR in place. To reverse one, write a new ADR with `Supersedes: ADR-NNN` and note it in the old one.

### Backlog: `backlog/`

- **When:** a piece of open or deferred work, one file each.
- **Naming:** `<item>.md`
- **Template:** Problem, Why deferred, What is known, Open questions.
- **Rules:** no status and no acceptance criteria: a backlog file is not approved work. Delete it once the work is done or dropped, and record an ADR only when the reason for dropping it matters later.

### Runbooks: [`runbooks/`](runbooks/)

- **When:** steps a person or agent runs to set up, operate, or recover the project.
- **Naming:** `<verb>-<object>.md`
- **Template:** Purpose, Prerequisites, numbered Steps, Verify, Troubleshooting.
- **Rules:** commands must be runnable.

## Other folders

- [`specs/`](specs/): requirements and approved plans with their acceptance criteria, `<feature>.md`, with a `Status: draft|approved|implemented` line near the top that is kept current.
- [`references/`](references/): material from external research, each with a `Source` URL and a `Retrieved` date.

The shared UI design standard stays at [`docs/DESIGN.md`](DESIGN.md) and is maintained with `b-design`. The token values are in `packages/ui/src/theme.css`.

## Shared rules

- Search for an existing doc and update it in place before creating one.
- Use lowercase kebab-case ASCII `.md` names with no dates. The exceptions are the `ADR-NNN-` prefix, `README.md`, and `DESIGN.md`.
- Write docs in English. Keep product UI copy and sample user input in Vietnamese, with an English gloss where the meaning is needed.
<!-- b-init-managed:end -->
