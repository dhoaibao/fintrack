import { loadEnv } from '../config/env.js';
import { runMigrations } from './run-migrations.js';

await runMigrations(loadEnv().DATABASE_URL);
console.log('Migrations are up to date');
