import { BrevoClient } from '@getbrevo/brevo';
import type { EmailMessage, EmailSender } from './email-sender.js';

/**
 * A send waits this long at most. One may be made while a row is locked, and the
 * library's own 60 seconds would hold it that long.
 */
const SEND_TIMEOUT_SECONDS = 15;

export interface BrevoEmailSenderOptions {
  apiKey: string;
  fromEmail: string;
  fromName?: string;
  fetch?: typeof fetch;
}

export class BrevoEmailSender implements EmailSender {
  private readonly client: BrevoClient;
  private readonly fromEmail: string;
  private readonly fromName: string;

  constructor(options: BrevoEmailSenderOptions) {
    this.fromEmail = options.fromEmail;
    this.fromName = options.fromName ?? 'FinTrack';
    this.client = new BrevoClient({
      apiKey: options.apiKey,
      timeoutInSeconds: SEND_TIMEOUT_SECONDS,
      // A send is retried by its caller, which counts its attempts. The library
      // retrying too could send one email several times.
      maxRetries: 0,
      ...(options.fetch ? { fetch: options.fetch } : {}),
    });
  }

  async send(message: EmailMessage): Promise<void> {
    await this.client.transactionalEmails.sendTransacEmail({
      sender: { email: this.fromEmail, name: this.fromName },
      to: [{ email: message.to }],
      subject: message.subject,
      textContent: message.text,
      htmlContent: message.html,
    });
  }
}
