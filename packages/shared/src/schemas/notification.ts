import { z } from 'zod';
import { vndTotalSchema } from './budget.js';
import { idSchema, isoDateSchema, isoDateTimeSchema } from './common.js';
import { debtKindSchema } from './debt.js';

export const notificationTypes = ['jar_alert', 'debt_due'] as const;
export const notificationTypeSchema = z.enum(notificationTypes);
export type NotificationType = z.output<typeof notificationTypeSchema>;

/**
 * What a notification says, frozen when it was made (ADR-038). It is only
 * displayed; the money of the budget and of the debts stays the truth. Money
 * comes from sums, so it travels as a total.
 */
export const jarAlertPayloadSchema = z.object({
  type: z.literal('jar_alert'),
  bucketName: z.string().min(1).max(60),
  periodStart: isoDateSchema,
  periodEnd: isoDateSchema,
  spent: vndTotalSchema,
  limit: vndTotalSchema,
  percent: z.int().min(0),
});

export const debtDuePayloadSchema = z.object({
  type: z.literal('debt_due'),
  debtId: idSchema,
  debtName: z.string().min(1).max(100),
  kind: debtKindSchema,
  dueOn: isoDateSchema,
  amount: vndTotalSchema,
});

export const notificationPayloadSchema = z.discriminatedUnion('type', [
  jarAlertPayloadSchema,
  debtDuePayloadSchema,
]);

export const notificationSchema = z.object({
  id: idSchema,
  payload: notificationPayloadSchema,
  createdAt: isoDateTimeSchema,
  read: z.boolean(),
});

/** The newest in-app rows of one member in one workspace. */
export const notificationListSchema = z.object({
  notifications: z.array(notificationSchema),
  /** Every unread in-app row, also those past the list's length. */
  unread: z.int().min(0),
});

export const notificationSettingSchema = z.object({
  type: notificationTypeSchema,
  inApp: z.boolean(),
  email: z.boolean(),
});

export const notificationSettingsSchema = z.object({
  /** One for each type, in the order of the types. */
  settings: z.array(notificationSettingSchema),
});

export const updateNotificationSettingInputSchema = z.strictObject({
  inApp: z.boolean(),
  email: z.boolean(),
});

export type JarAlertPayload = z.output<typeof jarAlertPayloadSchema>;
export type DebtDuePayload = z.output<typeof debtDuePayloadSchema>;
export type NotificationPayload = z.output<typeof notificationPayloadSchema>;
export type NotificationPayloadWire = z.input<typeof notificationPayloadSchema>;
export type Notification = z.output<typeof notificationSchema>;
export type NotificationList = z.output<typeof notificationListSchema>;
export type NotificationSetting = z.output<typeof notificationSettingSchema>;
export type NotificationSettings = z.output<typeof notificationSettingsSchema>;
export type UpdateNotificationSettingInput = z.output<
  typeof updateNotificationSettingInputSchema
>;
