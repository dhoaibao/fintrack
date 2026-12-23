// Runs the integration tests. `bun test` has no global setup, so this file
// makes the database, runs the tests, and drops it (ADR-102). Needs the
// PostgreSQL from infra/docker-compose.dev.yml and a built dist/.
import { spawn, type ChildProcess } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import setup from './global-setup.js';

const apiRoot = fileURLToPath(new URL('../../../', import.meta.url));
const files = readdirSync(new URL('../', import.meta.url))
  .filter((name) => name.endsWith('.int-spec.ts'))
  .sort()
  .map((name) => `./test/integration/${name}`);

// A signal must not end this process while its database exists, so the
// handlers are here before the database is. Ctrl+C reaches the tests too.
let interrupted = false;
let tests: ChildProcess | undefined;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT'] as const) {
  process.on(signal, () => {
    interrupted = true;
    tests?.kill(signal);
  });
}

let testUrl = '';
const drop = await setup({
  provide: (_key, url) => {
    testUrl = url;
  },
});

let code = 1;
try {
  if (!interrupted) {
    const child = spawn(
      process.execPath,
      [
        '--tsconfig-override=../../packages/config/tsconfig.node.json',
        'test',
        // Each file starts clean, and one runs at a time.
        '--isolate',
        '--timeout',
        '30000',
        '--preload',
        './test/integration/support/use-test-database.ts',
        ...(process.argv.length > 2 ? process.argv.slice(2) : files),
      ],
      {
        cwd: apiRoot,
        stdio: 'inherit',
        env: {
          ...process.env,
          TZ: 'Asia/Ho_Chi_Minh',
          TEST_DATABASE_URL: testUrl,
          BETTER_AUTH_SECRET: 'integration-only-secret-at-least-32-chars',
          BETTER_AUTH_URL: 'http://localhost:3000',
          BREVO_API_KEY: 'integration-only-brevo-key',
          EMAIL_FROM: 'noreply@fintrack.test',
          // Blank means Google is off, whatever the shell exports.
          GOOGLE_CLIENT_ID: '',
          GOOGLE_CLIENT_SECRET: '',
          // Blank means there is no admin origin; a test that needs one sets it.
          ADMIN_ORIGIN: '',
        },
      },
    );
    tests = child;
    code = await new Promise((done) => {
      child.on('exit', (exit) => done(exit ?? 1));
      child.on('error', () => done(1));
    });
  }
} finally {
  await drop();
}
process.exit(interrupted ? 1 : code);
