<!-- b-init-managed:start -->
# Docs

## Where a doc goes

Choose the folder by the doc's purpose. Its README defines the naming, template, and rules.

| The doc records | Folder |
| --- | --- |
| Material sourced from external research | [`references/`](references/README.md) |
| How to set up or operate the project | [`runbooks/`](runbooks/README.md) |
| A decision (ADR) | [`decisions/`](decisions/README.md) |
| As-built structure and diagrams | [`architecture/`](architecture/README.md) |
| Requirements and approved plans | [`specs/`](specs/README.md) |

The shared UI design standard is the exception: it lives at [`docs/DESIGN.md`](DESIGN.md) and is maintained with `b-design`. The design canvas (source of truth) and tokens are in `docs/design-assets/`.

## Language

Write docs in English. Keep product UI copy and sample user input in Vietnamese, with an English gloss where the meaning is needed.

## Shared naming

Use lowercase kebab-case ASCII `.md` filenames with no dates. `README.md` and `DESIGN.md` are the exceptions to the lowercase rule.

## Update before creating

Search for an existing doc and update it in place before creating one.
<!-- b-init-managed:end -->
