/** The database that run-integration.ts made for this run. */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('Run the integration tests with bun run test:integration');
  }
  return url;
}
