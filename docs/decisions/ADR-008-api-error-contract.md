# ADR-008: API error format

- Status: Accepted
- Date: 2026-11-26
- Supersedes: —

## Context

[Phase 1, section 3](../specs/phase-1-foundation.md) asks for errors in one consistent format with an error code, without saying which format. The web app will branch on it to show Vietnamese messages. The auth endpoints of Better Auth answer outside the NestJS exception filters; whether their error body matches this format has not been verified.

Considered:

- A flat body with a code. Chosen: it is small, and it is expected, but not yet verified, to line up with the Better Auth body.
- RFC 9457 `problem+json` with a `code` field. A standard, but the auth endpoints would still answer in another shape.
- A body wrapped in `error`. Easy to extend, but unlike the auth endpoints.

## Decision

Every error response from a NestJS route has this body, defined as `apiErrorSchema` in `packages/shared`:

```json
{ "code": "VALIDATION_FAILED", "message": "...", "details": [{ "path": ["name"], "message": "..." }] }
```

- Clients branch on `code`. `message` and `details[].message` are English text for developers and are never shown to users.
- `details` is present only when there is something to point at, today for schema validation issues.

| Case | Status | `code` |
| --- | --- | --- |
| A parameter fails its schema | 400 | `VALIDATION_FAILED`, with `details` |
| The JSON body cannot be parsed | 400 | `VALIDATION_FAILED` |
| 401 | 401 | `UNAUTHORIZED` |
| 403 | 403 | `FORBIDDEN` |
| 404, including an unknown `/api` route | 404 | `NOT_FOUND` |
| 409 | 409 | `CONFLICT` |
| 429 | 429 | `RATE_LIMITED` |
| Any other 4xx | unchanged | `BAD_REQUEST` |
| Any 5xx, and anything unexpected | unchanged, or 500 | `INTERNAL_ERROR` |

- Throw `AppError` for an expected failure. It is the only way to send a tailored message: its 4xx `message` and `details` reach the client.
- The `message` of any other 4xx `HttpException` is replaced with the standard status text, such as `Not Found`, and an unparsable JSON body gets `Malformed request body`. The messages of the framework quote the request: the URL, a path parameter, a header, or the body.
- A validation detail for an unrecognized key says only `Unrecognized key`. A `path` can still name keys of the input where a schema validates them.
- A 5xx response always says `Internal server error`.
- Server errors are logged with their names, error codes, stack frames, and causes, but without their messages. A failed database query quotes its parameters, which can hold amounts and typed text.
- A new code is added to `apiErrorCodeSchema` together with the first response that uses it.

Paths outside `/api` are not part of the API and keep the Express default.

### Better Auth error responses

Better Auth handles `/api/auth/*` directly through `httpAdapter.use` outside NestJS exception filters:

- Route errors (such as `403` `EMAIL_NOT_VERIFIED` or `401` `INVALID_EMAIL_OR_PASSWORD`) return `{ "code": "<BETTER_AUTH_CODE>", "message": "..." }` using Better Auth's own error codes rather than `apiErrorCodeSchema`.
- Rate-limit `429` responses return `{ "message": "Too many requests. Please try again later." }` with an `X-Retry-After` header and no `code` field.

## Consequences

- The web app can parse every NestJS error with one schema and map codes to Vietnamese text, while `/api/auth/*` handlers are handled separately for Better Auth error codes and 429 responses without `code`.
- Logs of server errors are less informative: to see a message, reproduce the failure.
- The `message` and `details` of a 4xx `AppError` reach the client, so they must hold no secrets and no echo of user input. The same applies to messages written in schema refinements.
