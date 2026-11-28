# ADR-015: Build the features first, deploy last

- Status: Accepted
- Date: 2026-11-28
- Supersedes: no earlier ADR; changes the roadmap and AC-1 of [architecture.md](../specs/architecture.md)

## Context

The roadmap put the first deployment at the start of phase 2, and AC-1 of the architecture spec required every phase from phase 2 on to end with a version running on the VPS. The deployment spec grew large and still had open review findings before any phase 2 feature was built. On 2026-11-28 the user chose to build the features first and deploy last.

## Decision

1. **Order:** [AI quick add](../specs/phase-2-ai-quick-add.md) (phase 2), then [financial planning](../specs/phase-3-financial-planning.md) (phase 3), then requirements 1–3 of [phase 4](../specs/phase-4-public-launch.md) (statement import, PWA, account and data), then deployment.
2. **The deployment stage** holds [the deployment spec](../specs/phase-2-first-deployment.md), requirements 4–5 of phase 4 (legal and operations), and AC-1, AC-6, and AC-7 of phase 4. Any other check that needs the server or a real HTTPS address also waits for it, such as installing the PWA on a real phone. Phase 4 is `implemented` only after this stage.
3. **Until then,** each phase is verified on a local machine. AC-1 of the architecture spec now applies to the deployment stage.
4. **Unchanged:** row-level security comes before the first VPS deployment ([ADR-013](ADR-013-workspace-isolation-rls.md)), and a tested restore comes before FinTrack is opened to others (AC-3 of the architecture spec).
5. **Before deployment work starts,** the deployment spec, with its open findings, and [ADR-014](ADR-014-production-deployment.md) are reviewed again, because both were written before these features exist.

## Consequences

- Problems that appear only on the real server will be found late.
- There is no automated backup until deployment, so the planned backup does not protect real data entered on a local machine.
- ADR-013 names only today's business tables. The row-level security work also has to cover the ones these phases add.
- The AI quick add spec names a Docker secret for the AI master key. It has to say how the key is supplied on a local machine, where [ADR-014](ADR-014-production-deployment.md) notes that the API reads only environment variables.
