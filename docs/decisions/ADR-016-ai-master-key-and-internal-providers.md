# ADR-016: AI master key in the environment, internal providers by operator only

- Status: Accepted
- Date: 2026-11-28
- Supersedes: ADR-003 (where the master key lives and how internal `base_url`s are allowed; the rest of ADR-003 stands)

## Context

[ADR-003](ADR-003-ai-providers.md) keeps the AI master key in a Docker secret and allows internal addresses through a separate flag for self-hosted Ollama. The API reads only environment variables, so [ADR-014](ADR-014-production-deployment.md) rejects Docker secrets read from files and leaves the AI master key open. Features are now built on a local machine before deployment ([ADR-015](ADR-015-feature-first-delivery-order.md)). Public sign-up is planned, so a flag that a user could set would let any user make the server call its internal network.

## Decision

1. **Master key:** the API reads it from an environment variable: locally from `.env` like the other secrets, and on the server from the env file of the `api` service (ADR-014, point 7). It never comes from the database, an image, or a user setting.
2. **Internal providers:** the only exception to the public-address rule is a list of origins that the operator sets in a server environment variable. A listed origin may use http only when it resolves to a loopback or private address; anywhere else it needs https. No user or workspace setting adds an exception.

The full `base_url` rules are in [Phase 2: AI quick add](../specs/phase-2-ai-quick-add.md).

## Consequences

- The master key has the same protection as the other environment secrets: anyone who can read the process environment or the env file can read it.
- Every workspace can use a listed origin, so the operator lists only a service that all users may call.
- Over http on a private network, anyone who can observe that network can read the key and the data sent. The user accepted this so that a self-hosted Ollama works without TLS.
- Losing the master key makes the stored provider keys unreadable; users have to enter them again.
- The deployment stage has to pass both variables to the `api` service. The deployment spec does not list them yet.
