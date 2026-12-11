import {
  adminDisableUserInputSchema,
  adminUserListSchema,
  adminUserSchema,
  apiErrorSchema,
  type AdminUser,
  type AdminUserFilter,
  type AdminUserList,
  type ApiErrorCode,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import type { z } from 'zod';
import { languageInEffect } from './language-in-effect.js';

export const OTHER_ERROR_MESSAGE =
  'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại.';

const GRANT_REFUSED =
  'Chỉ cấp quyền cho tài khoản đã xác thực email và đang hoạt động.';

/** The words of the action rules (docs/specs/admin-portal.md). */
export const RULE_MESSAGES = {
  SELF_ACTION:
    'Bạn không thể thực hiện thao tác này với chính tài khoản của mình.',
  TARGET_IS_ADMIN:
    'Hãy thu hồi quyền quản trị trước khi vô hiệu hóa tài khoản này.',
  NOT_VERIFIED: GRANT_REFUSED,
  TARGET_DISABLED: GRANT_REFUSED,
  LAST_ADMIN: 'Cần giữ lại ít nhất một quản trị viên.',
} satisfies Partial<Record<ApiErrorCode, string>>;

const GRANT_REFUSED_EN =
  'Only an active account with a verified email can be given the role.';

/** The messages above, beside their English (ADR-090). */
export const API_ERROR_COPY = defineCopy(
  { other: OTHER_ERROR_MESSAGE, rules: RULE_MESSAGES },
  {
    other: 'Could not complete the request right now. Please try again.',
    rules: {
      SELF_ACTION: 'You cannot do this to your own account.',
      TARGET_IS_ADMIN: 'Revoke the admin role before disabling this account.',
      NOT_VERIFIED: GRANT_REFUSED_EN,
      TARGET_DISABLED: GRANT_REFUSED_EN,
      LAST_ADMIN: 'At least one admin has to remain.',
    },
  },
);

export class ApiRequestError extends Error {
  readonly status: number;
  /** Null when the body is not an error of the API. */
  readonly code: ApiErrorCode | null;

  constructor(status: number, code: ApiErrorCode | null) {
    const words = API_ERROR_COPY[languageInEffect()];
    const rules: Partial<Record<ApiErrorCode, string>> = words.rules;
    super((code && rules[code]) || words.other);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  options: { method?: 'GET' | 'POST'; body?: unknown; signal?: AbortSignal },
): Promise<z.output<Schema>> {
  const { method = 'GET', body, signal } = options;
  const response = await fetch(path, {
    method,
    credentials: 'include',
    signal,
    headers:
      body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(
      await response.json().catch(() => null),
    );
    throw new ApiRequestError(
      response.status,
      parsed.success ? parsed.data.code : null,
    );
  }

  return schema.parse(await response.json());
}

export function fetchUsers(
  params: { query?: string; filter: AdminUserFilter; cursor?: string },
  options: { signal?: AbortSignal } = {},
): Promise<AdminUserList> {
  const search = new URLSearchParams();
  const query = params.query?.trim();
  if (query) search.set('query', query);
  if (params.filter !== 'all') search.set('filter', params.filter);
  if (params.cursor) search.set('cursor', params.cursor);
  const tail = search.size > 0 ? `?${search}` : '';
  return requestJson(`/api/admin/users${tail}`, adminUserListSchema, options);
}

export function fetchUser(
  userId: string,
  options: { signal?: AbortSignal } = {},
): Promise<AdminUser> {
  return requestJson(userPath(userId), adminUserSchema, options);
}

export type UserAction =
  'disable' | 'enable' | 'sign-out-all' | 'grant-admin' | 'revoke-admin';

/** Answers the account as it is after the action. */
export function actOnUser(
  userId: string,
  action: UserAction,
  reason?: string,
): Promise<AdminUser> {
  return requestJson(`${userPath(userId)}/${action}`, adminUserSchema, {
    method: 'POST',
    ...(action === 'disable' && {
      body: adminDisableUserInputSchema.parse({ reason }),
    }),
  });
}

function userPath(userId: string) {
  return `/api/admin/users/${encodeURIComponent(userId)}`;
}
