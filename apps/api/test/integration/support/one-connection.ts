import type pg from 'pg';

const LIMIT_MS = 3_000;

/**
 * Runs `work` with one connection of the pool left free. Work that asks for a
 * second one while it holds the first waits for itself, so it fails after a
 * limit instead of hanging.
 */
export async function withOneFreeConnection<T>(
  pool: pg.Pool,
  work: () => Promise<T>,
): Promise<T> {
  const held: pg.PoolClient[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<T> | undefined;
  try {
    while (held.length < pool.options.max - 1) {
      held.push(await pool.connect());
    }
    running = work();
    return await Promise.race([
      running,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('No answer with one free connection')),
          LIMIT_MS,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
    for (const client of held) client.release();
    // Work that was waiting gets a connection now, and ends before the test.
    await running?.catch(() => undefined);
  }
}
