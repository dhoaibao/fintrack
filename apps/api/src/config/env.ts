import pg from 'pg';
import { z } from 'zod';

/**
 * `pg` parses the URL its own way: without a name it falls back to one from the
 * environment or the user, it decodes only some percent escapes, and it keeps
 * stray spaces. So this checks the name that `pg` will use, which must be the
 * plain name written in the path. PostgreSQL keeps at most 63 bytes of it.
 */
function namesDatabase(value: string) {
  try {
    // A client that is never connected only reads its configuration.
    const { database = '' } = new pg.Client({ connectionString: value });
    return (
      /^[\w-]{1,63}$/.test(database) &&
      new URL(value).pathname === `/${database}`
    );
  } catch {
    return false;
  }
}

function isHttpOrigin(value: string) {
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.origin === value &&
      url.username === '' &&
      url.password === ''
    );
  } catch {
    return false;
  }
}

const envSchema = z.object({
  // The message must not quote the value: it holds the database password.
  DATABASE_URL: z
    .string({ error: 'is required' })
    .regex(/^postgres(ql)?:\/\//, {
      error: 'must start with postgres://',
      abort: true,
    })
    .refine(
      namesDatabase,
      'must be a URL that ends with a database name of letters, digits, _ or -',
    ),
});

const authEnvSchema = z.object({
  // Messages must never quote values: they hold signing secrets and API keys.
  BETTER_AUTH_SECRET: z
    .string({ error: 'is required' })
    .min(32, 'must be at least 32 characters'),
  BETTER_AUTH_URL: z
    .string({ error: 'is required' })
    .refine(
      isHttpOrigin,
      'must be an http(s) origin URL without path, query, or hash',
    ),
  BREVO_API_KEY: z
    .string({ error: 'is required' })
    .refine((value) => value.trim().length > 0, 'must not be empty'),
  EMAIL_FROM: z
    .string({ error: 'is required' })
    .pipe(z.email('must be a valid email address')),
});

export type Env = z.output<typeof envSchema>;
export type AuthEnv = z.output<typeof authEnvSchema>;

function parseEnv<Schema extends z.ZodType>(
  schema: Schema,
  source: NodeJS.ProcessEnv,
): z.output<Schema> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join('.')} ${issue.message}`,
    );
    throw new Error(`Invalid environment: ${problems.join('; ')}`);
  }
  return result.data;
}

/** Reads and validates the environment of the API, worker, and migrator. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  return parseEnv(envSchema, source);
}

/** Reads and validates the auth and email environment of the HTTP API. */
export function loadAuthEnv(source: NodeJS.ProcessEnv = process.env): AuthEnv {
  return parseEnv(authEnvSchema, source);
}
