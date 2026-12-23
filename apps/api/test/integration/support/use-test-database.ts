import { BrevoEmailSender } from '../../../src/notification/brevo-email-sender.js';
import { testDatabaseUrl } from './test-database-url.js';

// Everything a test starts, including the worker process, uses the test database.
process.env.DATABASE_URL = testDatabaseUrl();

// The test environment has email settings, which the API needs to start. No
// test may reach Brevo with them: one that expects an email spies on this.
BrevoEmailSender.prototype.send = () =>
  Promise.reject(new Error('An integration test must not send real email'));
