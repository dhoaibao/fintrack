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

export type Env = z.output<typeof envSchema>;

/** Reads and validates the environment of the API, worker, and migrator. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join('.')} ${issue.message}`,
    );
    throw new Error(`Invalid environment: ${problems.join('; ')}`);
  }
  return result.data;
}
