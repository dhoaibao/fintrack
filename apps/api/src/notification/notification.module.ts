import { Module } from '@nestjs/common';
import { loadEmailEnv } from '../config/env.js';
import { BrevoEmailSender } from './brevo-email-sender.js';
import {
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
 * The email sender alone, which sign-in and the notification center use. The
 * API still fails to start without email settings: sign-in requires them.
 */
@Module({
  providers: [
    { provide: EMAIL_SENDER, useFactory: createSender },
    { provide: EMAIL_ENABLED, useFactory: () => loadEmailEnv() !== null },
  ],
  exports: [EMAIL_SENDER, EMAIL_ENABLED],
})
export class NotificationModule {}
