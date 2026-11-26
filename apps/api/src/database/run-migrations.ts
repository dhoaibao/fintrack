import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

// The same relative path works from src/ and from the built dist/.
const migrationsFolder = fileURLToPath(
  new URL('../../drizzle', import.meta.url),
);

/** Throws unless the server put the client in the database that it asked for. */
async function requireRequestedDatabase(client: pg.Client) {
  const result = await client.query<{ name: string }>(
    'select current_database() as name',
  );
  if (result.rows[0]?.name !== client.database) {
    throw new Error('Connected to another database than the requested one');
  }
}

/** Applies the migrations that the database does not have yet. */
export async function runMigrations(connectionString: string): Promise<void> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await requireRequestedDatabase(client);
    await migrate(drizzle(client), { migrationsFolder });
  } finally {
    await client.end();
  }
}
