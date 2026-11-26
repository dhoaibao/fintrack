# NestJS 12

- Source:
  - https://endoflife.date/nestjs
  - https://www.infoq.com/news/2026/10/nestjs-12-observability/
  - https://docs.nestjs.com/migration-guide
  - https://docs.nestjs.com/application/validation
  - https://docs.nestjs.com/application/serialization
  - https://docs.nestjs.com/openapi/introduction
  - https://api.github.com/repos/nestjs/nest/releases/tags/v12.0.0 (also `v11.2.11`, `v11.2.12`, `v12.6.2`)
  - https://registry.npmjs.org/@nestjs/core (and the other packages named below)
  - https://raw.githubusercontent.com/nodejs/Release/main/schedule.json
  - https://nodejs.org/dist/index.json
- Retrieved: 2026-11-26
- Version: `@nestjs/core`, `common`, and `platform-express` 12.6.2 (2026-11-25); `cli` 12.0.15; `schematics` 12.0.16; `swagger` 12.1.2. First stable release 12.0.0 on 2026-08-27.

## Summary

NestJS 12 is the latest major version and is actively supported. The 11 line is not limited to security patches: 11.2.11 (2026-11-18) and 11.2.12 (2026-11-25) also backport ordinary fixes. The research found no formal support policy published by Nest. Nothing here was installed or run.

## Key facts

### Modules and tooling

- The core packages are ESM. CommonJS apps load them through `require(esm)`, which needs Node.js 20.19+ or 22.12+. Jest can load v12 only on Node.js 24.9+.
- `nest new` asks for CommonJS or ESM. ESM needs `.js` extensions on relative imports and has no `__dirname` or `require`.
- The CLI was rebuilt. New ESM projects default to Vitest, new CommonJS projects to Jest, and all new projects use oxlint.
- `@nestjs/observe` is the new official observability package and is opt-in.
- `ConsoleLogger` structured parameters are on by default. Route conflict checks (`routeConflictPolicy`) are opt-in.
- `platform-express` depends on Express 5.3.0.
- The schematics require TypeScript `^6` and the CLI depends on `~6.0.2`.

### Node.js versions

| Use | Declared minimum |
| --- | --- |
| Running an app | 20.19+ or 22.12+ |
| CLI generators and `upgrade` | 22.22.3+, 24.15+, or 26+ |
| [`@thallesp/nestjs-better-auth`](better-auth-nestjs.md) | 22.22.1+ |

| Node.js line | Status | End of life |
| --- | --- | --- |
| 20 | Ended | 2026-04-30 |
| 22 | Supported | 2027-04-30 |
| 24 | Maintenance since 2026-10-20 | 2028-04-30 |
| 26 | LTS since 2026-10-28 | 2029-04-30 |

### Validation with Standard Schema

```ts
import { StandardSchemaValidationPipe } from '@nestjs/common';

app.useGlobalPipes(new StandardSchemaValidationPipe());

const createUserSchema = z.object({ /* ... */ });
type CreateUserDto = z.infer<typeof createUserSchema>;

@Post()
create(@Body({ schema: createUserSchema }) dto: CreateUserDto) {}
```

- Parameters without a `schema` pass through unvalidated, and the `schema` option does nothing without the pipe.
- The TypeScript type is annotated by hand.
- Options: `transform` (default `true`), `validateCustomDecorators` (default `false`), `errorHttpStatusCode` (400), `exceptionFactory`, `maxErrorMessagesLength`.
- `ValidationPipe` with class-validator is still supported; InfoQ describes it as still the documented default.
- `validationSchema` in `@nestjs/config` also accepts Standard Schema.

### Serialization

- Use `StandardSchemaSerializerInterceptor` with `@SerializeOptions({ schema })`; register it globally through `APP_INTERCEPTOR` or `app.get(Reflector)`.
- For arrays and streamed objects, pass the single-item schema. `z.object` strips undeclared keys, and a mismatch returns 500.
- `null`, primitives, `StreamableFile`, and handlers without a schema pass through unchanged.

### OpenAPI

- Schemas on route parameters are picked up. Zod 4.2+ converts natively through Standard JSON Schema; otherwise use `standardSchemaConverter` with `zod-openapi`.
- Guards do not run for the Swagger UI, JSON, or YAML routes.
- How to declare response schemas for Swagger was not checked.

## Implications for this repo

- Start `apps/api` on NestJS 12 with Express and use Zod through Standard Schema ([ADR-001](../decisions/ADR-001-tech-stack.md)).
- Register the validation pipe globally and give every body, query, and path parameter a schema. A route without one is unvalidated, and a response without a serializer schema is not filtered by one.
- Use TypeScript 6, not 7.
- Choose the Node.js version when scaffolding. Node.js 22.22.3+ meets every minimum above. The research suggests 24.15+ as the conservative choice, or 26 as the newer LTS. Only declared minimums were checked, not runtime compatibility.
- Inference, untested: an ESM project with Vitest fits ADR-001 and avoids the Jest problem with the [ESM-only auth package](better-auth-nestjs.md). Vitest setup for decorator metadata was not checked.
- If Swagger is exposed in production, protect its routes separately from the global guards.
