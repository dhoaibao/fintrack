// The settings of the tests that need no database (ADR-102). Assigned here, not
// read from a file, so that nothing the shell exports wins.
Object.assign(process.env, {
  // Nothing listens on port 1, so a test that starts to query fails instead of
  // reaching a real database.
  DATABASE_URL: 'postgres://unused:unused@127.0.0.1:1/unused',
  BETTER_AUTH_SECRET: 'test-only-secret-at-least-32-characters-long',
  BETTER_AUTH_URL: 'http://localhost:3000',
  BREVO_API_KEY: 'test-only-brevo-key',
  EMAIL_FROM: 'noreply@fintrack.test',
  // Blank means Google is off, whatever the shell exports.
  GOOGLE_CLIENT_ID: '',
  GOOGLE_CLIENT_SECRET: '',
});
