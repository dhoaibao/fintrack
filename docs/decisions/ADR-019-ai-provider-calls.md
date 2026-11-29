# ADR-019: How the API calls AI providers

- Status: Accepted
- Date: 2026-11-29
- Supersedes: ADR-003 (how each protocol enforces the output format; the rest of ADR-003 stands)

## Context

[ADR-003](ADR-003-ai-providers.md) names three protocols and says that each enforces the output format its own way: a JSON schema, tool use, or `responseSchema`. By 2026-11-29 the public documentation of the providers says that current Claude models refuse a forced tool call, that version `2026-10-21` of Anthropic's API refuses `temperature` on every model, and that Gemini's `responseSchema` is deprecated. The [AI quick add spec](../specs/phase-2-ai-quick-add.md) sets the rules for `base_url`, for what a provider may be sent, and for reading its answer. Run 5b of slice 5 builds the calls and the connection test. On 2026-11-29 the user chose not to send a temperature to Anthropic, and approved the rest with the plan of the run.

## Decision

### Calling an address that a user chose

All calls go through `apps/api/src/ai/outbound.ts`.

- The host is resolved once for each request, and **every** address must be allowed. The connection goes to one of those addresses, so an answer of DNS that changes afterwards changes nothing. A host that is itself an address is checked as it is.
- The checked addresses are tried one at a time until a connection opens (Node's `autoSelectFamily`, which also takes the two families in turn), so one record that cannot be reached does not fail the call. The request is written only on the connection that opened. After that, nothing is tried again: a TLS failure, a reset, or a cut off answer ends the call.
- **At most 4 addresses of each family are tried,** in the order DNS gave them, because the owner of a name decides how many it has and each try is a connection attempt from the server. The user chose this on 2026-11-29. An address that is not tried must still pass the check.
- What is allowed: for https to any host, public unicast only. For http to a listed origin, only loopback, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `::1`, and `fc00::/7`. For https to a listed origin, any address, as the spec says.
- IPv4 that is not public is refused by range. IPv6 is allowed only in `2000::/3`, without the ranges kept for protocols, documentation, and 6to4. So every form that embeds an IPv4 address is refused, also one that embeds a public address.
- Each request has a connection of its own. No redirect is followed. No proxy of the environment is used. The certificate is always checked.
- Headers up to 16 KiB and a body up to 1 MiB are read. A body must be `application/json`, uncompressed, and valid UTF-8. The body of an answer other than 2xx is never read.
- One deadline, the profile's `timeoutMs`, covers the lookup, the connection, the answer, and the retry below.
- **Host names:** unless its origin is listed, the host of a `base_url` must be a DNS name of lowercase letters, digits, and inner hyphens, with an international name in punycode. This is checked when a profile is saved, and again before every call of a saved one.

### The three protocols

| Protocol | Request | Format enforced by |
| --- | --- | --- |
| `openai` | `POST {base}/chat/completions`, `Authorization: Bearer` | `response_format` with `json_schema`, strict |
| `anthropic` | `POST {base}/v1/messages`, `x-api-key`, `anthropic-version: 2026-10-21`, `max_tokens: 16000` | `output_config.format` |
| `gemini` | `POST {base}/v1beta/models/{model}:generateContent`, `x-goog-api-key` | `responseMimeType` and `responseJsonSchema` |

- So the `base_url` of an OpenAI-compatible profile holds the version path, such as `/v1`, and one of Anthropic or Gemini is the bare origin.
- **Temperature** is never sent to Anthropic, so the profile's setting does nothing there. Google documents that Gemini 3.6 and newer ignore it.
- An OpenAI-compatible request names no limit on the answer's length: servers differ in the field, and some models refuse one of the two.
- A Gemini model name may start with `models/`. What follows must be letters, digits, `.`, `_`, or `-`, because it is part of the path; anything else gives `refused_address` and sends nothing.
- The prompt always holds the schema and asks for JSON. Of the workspace it holds only the item text, the names and ids of wallets and categories, each category's kind, and today's date. The connection test sends no examples.
- **One retry:** after a 400 or 422, the same call is made once more without a format of the protocol and without a temperature (Gemini keeps `responseMimeType`). No other status is retried, and no message is read.

### Reading an answer

- The server chooses the answer, so reading it must take time in proportion to its size: lists are not given to a schema whole, the numbers of items and options are checked first, only the known fields are taken, and no pattern that can backtrack over the text is used. Whatever fails while reading is a schema mismatch.
- Only an answer that the protocol marks as finished is read; for example, a cut off or refused one is a schema mismatch. One Markdown block around the JSON is removed.
- If the profile's key is in any string or field name of the answer, also in a field that would be ignored, none of it is used.
- There must be one item for each item sent. Before `providerParsedTxSchema` checks an item: an id that was not sent becomes null (ids and `kind` are compared without regard to case), and in an item with a split the amounts are not read. After it, a category of the other kind becomes null, also one that an option would keep.
- In the schema, every property is required, so an option has null for what it does not change. An option therefore cannot remove a split that the item has, and the prompt asks for a split in the options only.

### Connection test and last call

- `POST …/ai-providers/test` tests the settings of a profile that is not saved, with the key sent along, and stores nothing. `POST …/ai-providers/:providerId/test` tests a saved profile, also a disabled one, with its stored key. Both read "cf 35k momo" and answer 200 with `outcome`, `httpStatus`, `latencyMs`, and the item on success. Both count against the limit of quick-add parses. Editing a profile with a blank key has no test of its own: the key is entered again, or the profile is saved and then tested.
- **Outcomes** extend the spec's list with `network_error` (a name that does not resolve, or a connection or TLS failure) and `key_unreadable` (the master key cannot read the stored key, or the row has another `key_version`; nothing is sent). A stored `base_url` that may no longer be saved gives `refused_address`.
- **Last call:** `lastCall` holds the outcome, status, and latency of the last test of a saved profile. It is written only while the stored key is the one that was tested, and a new key clears it. Other changes keep it. Of two tests, the last to end wins.

## Consequences

- The calls are built from the providers' documentation and are tested against servers on the test machine. They have not been tried against a real provider; a connection test from screen S07 will be the first.
- A successful TLS connection is not tested automatically, because that needs a certificate and its key. The tests cover a failed handshake; that the certificate and the name are checked is read from the code.
- The key is looked for as it is written. In other capitals, or split between fields, it would not be found; the spec does not ask for that.
- To a member, the outcomes tell `refused_address` from `network_error`, so a connection test shows whether an internal name resolves on the server. Nothing is sent to such a name. The spec asks for `refused_address`.
- An IPv6-only server that reaches IPv4 through NAT64 cannot call a provider that has only IPv4.
- A browser that goes away does not stop a call in progress; the profile's timeout does.
- Slice 6 calls `callProvider` with the items that the rules are not sure of, adds the examples, and records last calls from parses. The browser's 20-second limit on a parse ([ADR-018](ADR-018-command-palette.md)) must then fit the timeouts of the whole chain.
