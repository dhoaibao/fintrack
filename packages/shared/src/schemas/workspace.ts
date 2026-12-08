import { z } from 'zod';
import { idSchema } from './common.js';

/** How many workspaces a user may own, the personal one included (ADR-082). */
export const MAX_OWNED_WORKSPACES = 5;

export const workspaceNameSchema = z
  .string()
  .trim()
  .normalize('NFC')
  .min(1)
  .max(100);

export const workspaceRoleSchema = z.enum(['owner', 'member']);

export const workspaceSummarySchema = z.object({
  id: idSchema,
  name: z.string(),
  currency: z.string(),
  timezone: z.string(),
  monthStartDay: z.number().int(),
  role: workspaceRoleSchema,
  /** True only for the caller's own personal workspace. */
  personal: z.boolean(),
});

export const createWorkspaceInputSchema = z.strictObject({
  name: workspaceNameSchema,
});

export type WorkspaceRole = z.infer<typeof workspaceRoleSchema>;
export type WorkspaceSummary = z.infer<typeof workspaceSummarySchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceInputSchema>;
