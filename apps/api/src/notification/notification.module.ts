import { Module } from '@nestjs/common';
import { loadAuthEnv } from '../config/env.js';
import { BrevoEmailSender } from './brevo-email-sender.js';
import { EMAIL_SENDER } from './email-sender.js';

@Module({
  providers: [
    {
      provide: BrevoEmailSender,
      useFactory: () => {
        const env = loadAuthEnv();
        return new BrevoEmailSender({
          apiKey: env.BREVO_API_KEY,
          fromEmail: env.EMAIL_FROM,
        });
      },
    },
    {
      provide: EMAIL_SENDER,
      useExisting: BrevoEmailSender,
    },
  ],
  exports: [EMAIL_SENDER, BrevoEmailSender],
})
export class NotificationModule {}
