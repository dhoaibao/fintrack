import { inject } from 'vitest';

// Everything a test starts, including the worker process, uses the test database.
process.env.DATABASE_URL = inject('testDatabaseUrl');
