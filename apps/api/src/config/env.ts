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

const DEV_TRUSTED_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

/** Null when an entry of the comma-separated list is not an origin. */
function parseOriginList(value: string): string[] | null {
  if (value.trim() === '') {
    return [];
  }
  const origins = value.split(',').map((entry) => entry.trim());
  return origins.every(isHttpOrigin) ? origins : null;
}

function parseTrustedOrigins(
  value: string | undefined,
  nodeEnv: string | undefined,
) {
  if (value === undefined) {
    return nodeEnv === 'production' ? [] : [...DEV_TRUSTED_ORIGINS];
  }
  return parseOriginList(value);
}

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
  TRUSTED_ORIGINS: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().trim().optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
  ADMIN_ORIGIN: z.string().trim().optional(),
});

export type Env = z.output<typeof envSchema>;
export type AuthEnv = Omit<
  z.output<typeof authEnvSchema>,
  | 'TRUSTED_ORIGINS'
  | 'GOOGLE_CLIENT_ID'
  | 'GOOGLE_CLIENT_SECRET'
  | 'ADMIN_ORIGIN'
> & {
  TRUSTED_ORIGINS: string[];
  /** The origin of the admin app, or null while it is off (ADR-086). */
  ADMIN_ORIGIN: string | null;
  google: { clientId: string; clientSecret: string } | null;
};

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
  const result = authEnvSchema.safeParse(source);
  const parsedOrigins = parseTrustedOrigins(
    typeof source.TRUSTED_ORIGINS === 'string'
      ? source.TRUSTED_ORIGINS
      : undefined,
    source.NODE_ENV,
  );

  const problems: string[] = [];
  if (!result.success) {
    for (const issue of result.error.issues) {
      problems.push(`${issue.path.join('.')} ${issue.message}`);
    }
  }
  if (parsedOrigins === null) {
    problems.push(
      'TRUSTED_ORIGINS must be a comma-separated list of http(s) origin URLs',
    );
  }
  const clientId = result.data?.GOOGLE_CLIENT_ID;
  const clientSecret = result.data?.GOOGLE_CLIENT_SECRET;
  if (Boolean(clientId) !== Boolean(clientSecret)) {
    problems.push(
      'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together',
    );
  }
  const adminOrigin = result.data?.ADMIN_ORIGIN || null;
  if (adminOrigin !== null) {
    if (!isHttpOrigin(adminOrigin)) {
      problems.push(
        'ADMIN_ORIGIN must be an http(s) origin URL without path, query, or hash',
      );
    } else if (
      adminOrigin === result.data?.BETTER_AUTH_URL ||
      parsedOrigins?.includes(adminOrigin)
    ) {
      // The admin app is kept apart from the main app by its origin.
      problems.push(
        'ADMIN_ORIGIN must differ from BETTER_AUTH_URL and TRUSTED_ORIGINS',
      );
    }
  }
  if (problems.length > 0 || !result.success || parsedOrigins === null) {
    throw new Error(`Invalid environment: ${problems.join('; ')}`);
  }

  return {
    BETTER_AUTH_SECRET: result.data.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: result.data.BETTER_AUTH_URL,
    BREVO_API_KEY: result.data.BREVO_API_KEY,
    EMAIL_FROM: result.data.EMAIL_FROM,
    TRUSTED_ORIGINS: parsedOrigins,
    ADMIN_ORIGIN: adminOrigin,
    google: clientId && clientSecret ? { clientId, clientSecret } : null,
  };
}

export interface EmailEnv {
  apiKey: string;
  fromEmail: string;
}

/**
 * What sending email needs, or null when either value is missing or bad. The API
 * requires both through `loadAuthEnv`; the worker runs without them and then
 * sends nothing (ADR-038).
 */
export function loadEmailEnv(
  source: NodeJS.ProcessEnv = process.env,
): EmailEnv | null {
  const result = authEnvSchema
    .pick({ BREVO_API_KEY: true, EMAIL_FROM: true })
    .safeParse(source);
  return result.success
    ? {
        apiKey: result.data.BREVO_API_KEY,
        fromEmail: result.data.EMAIL_FROM,
      }
    : null;
}

/**
 * The origin that a link in an email of the worker starts with, or null when
 * `BETTER_AUTH_URL` is missing or bad: the email then has no link (ADR-070).
 */
export function loadAppOrigin(
  source: NodeJS.ProcessEnv = process.env,
): string | null {
  const result = authEnvSchema
    .pick({ BETTER_AUTH_URL: true })
    .safeParse(source);
  return result.success ? result.data.BETTER_AUTH_URL : null;
}

export interface AiEnv {
  /**
   * Encrypts the provider keys (ADR-016). Null when AI_MASTER_KEY is not 64 hex
   * characters: no provider key is then stored or used.
   */
  masterKey: Buffer | null;
  /** The origins that a provider may use although the usual rules refuse them. */
  allowedOrigins: string[];
}

const MASTER_KEY = /^[0-9a-f]{64}$/i;

/**
 * Reads the AI environment of the HTTP API. A bad master key only turns the
 * providers off, because quick add works without them. A bad origin list stops
 * the start, because the operator means it to allow something.
 */
export function loadAiEnv(source: NodeJS.ProcessEnv = process.env): AiEnv {
  const allowedOrigins = parseOriginList(source.AI_ALLOWED_ORIGINS ?? '');
  if (allowedOrigins === null) {
    // Without the value, which may hold a password.
    throw new Error(
      'Invalid environment: AI_ALLOWED_ORIGINS must be a comma-separated list of http(s) origin URLs',
    );
  }
  const key = source.AI_MASTER_KEY ?? '';
  return {
    masterKey: MASTER_KEY.test(key) ? Buffer.from(key, 'hex') : null,
    allowedOrigins,
  };
}
