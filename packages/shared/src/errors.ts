import { z } from 'zod';

/** The `code` of an API error. Clients branch on it, never on `message`. */
export const apiErrorCodeSchema = z.enum([
  'VALIDATION_FAILED',
  /** Any other 4xx that has no code of its own. */
  'BAD_REQUEST',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  /** This server cannot store a provider key: it has no valid master key. */
  'AI_KEYS_UNAVAILABLE',
  /** Quick add has no result: no provider of the workspace gave one. */
  'AI_NO_RESULT',
  /** The rules of the admin actions (docs/specs/admin-portal.md). */
  'SELF_ACTION',
  'TARGET_IS_ADMIN',
  'NOT_VERIFIED',
  'TARGET_DISABLED',
  'LAST_ADMIN',
  'INTERNAL_ERROR',
]);

export const apiErrorDetailSchema = z.object({
  /** Where the invalid value is, relative to the validated input. */
  path: z.array(z.union([z.string(), z.number()])),
  message: z.string(),
});

/** The body of every error response. `message` is for developers. */
export const apiErrorSchema = z.object({
  code: apiErrorCodeSchema,
  message: z.string(),
  details: z.array(apiErrorDetailSchema).optional(),
});

export type ApiErrorCode = z.output<typeof apiErrorCodeSchema>;
export type ApiErrorDetail = z.output<typeof apiErrorDetailSchema>;
export type ApiError = z.output<typeof apiErrorSchema>;
