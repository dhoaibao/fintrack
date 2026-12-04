import { Module } from '@nestjs/common';
import { loadAppOrigin, loadEmailEnv } from '../config/env.js';
import { BrevoEmailSender } from './brevo-email-sender.js';
import {
  APP_ORIGIN,
  EMAIL_ENABLED,
  EMAIL_SENDER,
  type EmailSender,
} from './email-sender.js';

/** Where nothing is configured, a send fails rather than seeming to work. */
function createSender(): EmailSender {
  const env = loadEmailEnv();
  return env
    ? new BrevoEmailSender(env)
    : {
        send: () => Promise.reject(new Error('Email is not configured')),
      };
}

/**
 * What sending email needs, which sign-in and the notification center use. The
 * API still fails to start without email settings: sign-in requires them.
 */
@Module({
  providers: [
    { provide: EMAIL_SENDER, useFactory: createSender },
    { provide: EMAIL_ENABLED, useFactory: () => loadEmailEnv() !== null },
    { provide: APP_ORIGIN, useFactory: () => loadAppOrigin() },
  ],
  exports: [EMAIL_SENDER, EMAIL_ENABLED, APP_ORIGIN],
})
export class NotificationModule {}
