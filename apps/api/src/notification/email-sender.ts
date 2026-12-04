export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

export const EMAIL_SENDER = Symbol('EMAIL_SENDER');

/** Whether email settings are there, so that a send can be tried at all. */
export const EMAIL_ENABLED = Symbol('EMAIL_ENABLED');

/** The origin of the app for the links of an email, or null for none. */
export const APP_ORIGIN = Symbol('APP_ORIGIN');
