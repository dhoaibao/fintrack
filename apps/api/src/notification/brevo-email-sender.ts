import { BrevoClient } from '@getbrevo/brevo';
import type { EmailMessage, EmailSender } from './email-sender.js';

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
