# ADR-030: No evaluation of AI quick add

- Status: Accepted
- Date: 2026-11-29
- Supersedes: the [AI quick add spec](../specs/phase-2-ai-quick-add.md) (the evaluation in section 6, slice 7, and AC-4) and the Phase 2 row of the [roadmap](../specs/architecture.md#roadmap)

## Context

The spec asked for an evaluation: 200 real inputs that the user labels, at least 90% correct on the first try, and the result committed. Of it, only the checker of the label file is built ([ADR-025](ADR-025-evaluation-labels.md)). The 200 labeled inputs do not exist, and nothing runs or scores them.

On 2026-11-29 the user chose to drop the evaluation: quick add is good enough for now, and it will be improved while it is used.

## Decision

- Slice 7, the evaluation in section 6 of the spec, and AC-4 are dropped. No "Evaluation result" section will be written. The other slices and criteria keep their numbers.
- "Correct on the first try" keeps its definition. A save records it, the provider screen shows its monthly share ([ADR-024](ADR-024-ai-monthly-figures.md)), and AC-15 stands.
- Phase 2 is done when slices 1 to 6 and 8 meet their acceptance criteria. No accuracy target is checked.
- `apps/eval`, `pnpm eval:check`, ADR-025, and [the runbook](../runbooks/check-evaluation-labels.md) stay. Nothing needs them. Removing them is a separate decision.

## Consequences

- The accuracy of quick add was never measured, so nothing says that it reaches 90%. The trial runs of 2026-11-29 on the development app, with few inputs and with expected results that an AI wrote, were for finding faults and are no such measure.
- A change to the prompt, the model, or the rule engine has no fixed set of inputs to compare with.
- In use, the monthly share is what shows quality. It counts saved parses only, so a sentence that the user gave up on does not lower it. A wrong reading shows up when the user corrects or reports it.

## Rejected

- **Keeping the evaluation as open work:** Phase 2 would stay unfinished for work that the user does not plan to do.
