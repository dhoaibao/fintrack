/** Injection token for the `pg` pool. Only the database module needs it. */
export const PG_POOL = Symbol('PG_POOL');
/** Injection token for the Drizzle database (`Db`). */
export const DB = Symbol('DB');
