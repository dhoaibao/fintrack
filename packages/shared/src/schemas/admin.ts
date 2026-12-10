import { z } from 'zod';
import { idSchema, isoDateTimeSchema } from './common.js';

// The wire format of the admin routes (docs/specs/admin-portal.md). It holds
// account facts only: no workspace name and no financial value.

export const adminUserFilterSchema = z.enum([
  'all',
  'admin',
  'disabled',
  'unverified',
]);
export const adminUserRoleSchema = z.enum(['user', 'admin']);
export const adminSignInMethodSchema = z.enum(['password', 'google']);

export const ADMIN_USERS_PAGE_SIZE = 50;
export const ADMIN_DISABLE_REASON_MAX = 200;

/** A query parameter left empty is the same as one left out. */
const blankAsAbsent = <Schema extends z.ZodType>(schema: Schema) =>
  z.preprocess(
    (value) =>
      typeof value === 'string' && value.trim() === '' ? undefined : value,
    schema,
  );

export const adminUserListQuerySchema = z.object({
  /** Part of a name or an email address. */
  query: blankAsAbsent(z.string().trim().max(100).optional()),
  filter: blankAsAbsent(adminUserFilterSchema.default('all')),
  /** The id of the last user of the page before. */
  cursor: blankAsAbsent(idSchema.optional()),
});

export const adminUserSchema = z.object({
  id: idSchema,
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  signInMethods: z.array(adminSignInMethodSchema),
  createdAt: isoDateTimeSchema,
  /** To about a day; null while the user has no session. */
  lastActiveAt: isoDateTimeSchema.nullable(),
  workspaceCount: z.number().int().nonnegative(),
  role: adminUserRoleSchema,
  disabled: z.boolean(),
  disableReason: z.string().nullable(),
});

export const adminUserListSchema = z.object({
  users: z.array(adminUserSchema),
  nextCursor: idSchema.nullable(),
});

export const adminDisableUserInputSchema = z.object({
  /** Only admins see it. Blank is no reason. */
  reason: z
    .string()
    .trim()
    .normalize('NFC')
    .max(ADMIN_DISABLE_REASON_MAX)
    .nullish()
    .transform((reason) => reason || null),
});

export type AdminUserFilter = z.output<typeof adminUserFilterSchema>;
export type AdminUserRole = z.output<typeof adminUserRoleSchema>;
export type AdminSignInMethod = z.output<typeof adminSignInMethodSchema>;
export type AdminUserListQuery = z.output<typeof adminUserListQuerySchema>;
export type AdminUser = z.output<typeof adminUserSchema>;
export type AdminUserList = z.output<typeof adminUserListSchema>;
export type AdminDisableUserInput = z.output<
  typeof adminDisableUserInputSchema
>;
