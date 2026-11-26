import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/**/*.schema.ts',
  out: './drizzle',
  // pg-boss keeps its tables in a schema of its own.
  schemaFilter: ['public'],
});
