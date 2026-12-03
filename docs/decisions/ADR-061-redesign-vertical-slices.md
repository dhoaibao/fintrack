# ADR-061: The backend parts of the redesign are built as vertical slices

- Status: Accepted
- Date: 2026-12-03
- Supersedes: in [ui-redesign.md](../specs/ui-redesign.md#parts-in-order), the split of the remaining work into part 13 (screens hidden behind flags) and part 14 (their backend)

## Context

The approved redesign builds eleven items without a backend first, hidden behind flags (part 13), and their API, shared schemas, and database afterwards (part 14), which needs its own spec and approval before any code. A hidden screen cannot be used or tried against real data, and would be built against an API that does not exist yet.

On 2026-12-03 the user asked for both parts in several automatic runs. They chose to build each group of items whole, approved the detailed [spec](../specs/ui-redesign-backend.md) once before the runs, and chose to create and switch workspaces without invitations or new member rights.

## Decision

1. **One slice per run:** each run builds the API, the shared schemas, the database, and the screens of its items, and turns them on. There is no stage of hidden screens.
2. **One spec:** [ui-redesign-backend.md](../specs/ui-redesign-backend.md) holds the behavior and acceptance of all eleven items. It stands for the detailed spec that part 14 required.
3. **Order:** the runs and their standing approval are in the [program record](../specs/ui-redesign-backend-runs.md).
4. **Kept:** no figure is invented, and nothing shows before its data is real (AC-5 of the redesign).

### Rejected

- **All screens hidden first, then the backend:** the screens could not be tried until the end, and might need rework once the API exists.
- **A spec approval before each run:** offered, and the user chose one approval.

## Consequences

- Each item can be used as soon as its run is committed.
- The flag `FEATURES.walletManagement` is turned on by the run that builds the wallet screen.
- The rule of ADR-047 that a part without a backend stays hidden holds until the run of that part.
