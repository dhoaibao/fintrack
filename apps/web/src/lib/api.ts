import {
  aiProviderSchema,
  aiProvidersSchema,
  aiProviderTestSchema,
  apiErrorSchema,
  budgetAutomationSchema,
  budgetViewSchema,
  categorySchema,
  confirmPendingItemInputSchema,
  createCategoryInputSchema,
  createDebtInputSchema,
  createGoalInputSchema,
  createRecurringRuleInputSchema,
  createTransactionInputSchema,
  createWalletInputSchema,
  createWorkspaceInputSchema,
  updateWalletInputSchema,
  debtPaymentInputSchema,
  debtPlanInputSchema,
  debtPurchaseInputSchema,
  debtScheduleInputSchema,
  debtsViewSchema,
  goalContributionInputSchema,
  gettingStartedSchema,
  goalsViewSchema,
  idSchema,
  merchantRulesResponseSchema,
  notificationListSchema,
  notificationSettingsSchema,
  overviewInsightsSchema,
  overviewSchema,
  pendingItemsResponseSchema,
  quickAddFiguresSchema,
  quickAddParseSchema,
  recurringRuleListSchema,
  recurringRuleSchema,
  savedQuickAddSchema,
  saveQuickAddInputSchema,
  transactionListSchema,
  transactionSchema,
  updateDebtInputSchema,
  updateGoalInputSchema,
  updateRecurringRuleInputSchema,
  updateTransactionInputSchema,
  walletArchivePreviewSchema,
  walletArchiveResultSchema,
  walletSchema,
  type AiProvider,
  type AiProviderTest,
  type ApiErrorCode,
  type ApiErrorDetail,
  type BudgetAutomation,
  type BudgetAutomationUpdate,
  type BudgetBucketCreate,
  type BudgetBucketUpdate,
  type BudgetCover,
  type BudgetLeftoverMove,
  type BudgetMethod,
  type BudgetPlanUpdate,
  type BudgetSetup,
  type BudgetStartDayChange,
  type BudgetView,
  type Category,
  type ConfirmPendingItemInput,
  type CreateAiProviderInput,
  type CreateCategoryInput,
  type CreateDebtInput,
  type CreateGoalInput,
  type CreateRecurringRuleInput,
  type CreateTransactionInput,
  type CreateWalletInput,
  type CreateWorkspaceInput,
  type DebtPaymentInput,
  type DebtPlanInput,
  type DebtPurchaseInput,
  type DebtScheduleInput,
  type DebtsView,
  type GoalContributionInput,
  type GettingStarted,
  type GoalsView,
  type MerchantRule,
  type NotificationList,
  type NotificationSettings,
  type NotificationType,
  type Overview,
  type OverviewInsights,
  type PendingListItem,
  type QuickAddFigures,
  type QuickAddParse,
  type RecurringRule,
  type SaveQuickAddInput,
  type Transaction,
  type TransactionFilter,
  type TransactionList,
  type UpdateAiProviderInput,
  type UpdateDebtInput,
  type UpdateGoalInput,
  type UpdateNotificationSettingInput,
  type UpdateRecurringRuleInput,
  type UpdateTransactionInput,
  type UpdateWalletInput,
  type Wallet,
  type WalletArchiveInput,
  type WalletArchivePreview,
  type WalletArchiveResult,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import { z } from 'zod';
import { languageInEffect } from './language-in-effect.js';

export const workspaceSummarySchema = z.object({
  id: idSchema,
  name: z.string(),
  currency: z.string(),
  timezone: z.string(),
  monthStartDay: z.number(),
  role: z.string(),
  /** Set by the API since ADR-082; absent reads as not personal. */
  personal: z.boolean().optional(),
});

export type WorkspaceSummary = z.output<typeof workspaceSummarySchema>;

const workspacesResponseSchema = z.object({
  workspaces: z.array(workspaceSummarySchema),
});

const walletsResponseSchema = z.object({
  wallets: z.array(walletSchema),
});

const categoriesResponseSchema = z.object({
  categories: z.array(categorySchema),
});

const VI_ERRORS: Record<ApiErrorCode, string> = {
  VALIDATION_FAILED: 'Vui lòng kiểm tra lại thông tin vừa nhập.',
  BAD_REQUEST: 'Yêu cầu không hợp lệ. Vui lòng thử lại.',
  UNAUTHORIZED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  NOT_FOUND: 'Không tìm thấy dữ liệu yêu cầu.',
  CONFLICT: 'Dữ liệu đã thay đổi. Vui lòng tải lại trang.',
  RATE_LIMITED: 'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
  AI_KEYS_UNAVAILABLE:
    'Chưa thể lưu hay dùng API key. Máy chủ chưa được cấu hình khóa mã hóa.',
  SELF_ACTION:
    'Bạn không thể thực hiện thao tác này với chính tài khoản của mình.',
  TARGET_IS_ADMIN:
    'Hãy thu hồi quyền quản trị trước khi vô hiệu hóa tài khoản này.',
  NOT_VERIFIED:
    'Chỉ cấp quyền cho tài khoản đã xác thực email và đang hoạt động.',
  TARGET_DISABLED:
    'Chỉ cấp quyền cho tài khoản đã xác thực email và đang hoạt động.',
  LAST_ADMIN: 'Cần giữ lại ít nhất một quản trị viên.',
  INTERNAL_ERROR: 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
};

const API_ERROR_MESSAGES = defineCopy(VI_ERRORS, {
  VALIDATION_FAILED: 'Please check what you entered.',
  BAD_REQUEST: 'The request is not valid. Please try again.',
  UNAUTHORIZED: 'Your session has expired. Please sign in again.',
  FORBIDDEN: 'You are not allowed to do this.',
  NOT_FOUND: 'We could not find what you asked for.',
  CONFLICT: 'The data has changed. Please reload the page.',
  RATE_LIMITED: 'You are going too fast. Please wait a moment and try again.',
  AI_KEYS_UNAVAILABLE:
    'API keys cannot be saved or used yet. The server has no encryption key.',
  SELF_ACTION: 'You cannot do this to your own account.',
  TARGET_IS_ADMIN: 'Revoke the admin role before disabling this account.',
  NOT_VERIFIED:
    'Only an active account with a verified email can be given the role.',
  TARGET_DISABLED:
    'Only an active account with a verified email can be given the role.',
  LAST_ADMIN: 'At least one admin has to remain.',
  INTERNAL_ERROR: 'Something went wrong on our side. Please try again later.',
});

export function mapApiErrorMessage(code: ApiErrorCode): string {
  const messages = API_ERROR_MESSAGES[languageInEffect()];
  return messages[code] ?? messages.INTERNAL_ERROR;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details: ApiErrorDetail[];
  readonly userMessage: string;

  constructor(
    status: number,
    code: ApiErrorCode,
    details: ApiErrorDetail[] = [],
  ) {
    const userMessage = mapApiErrorMessage(code);
    super(userMessage);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.userMessage = userMessage;
  }
}

async function parseErrorResponse(
  response: Response,
): Promise<ApiRequestError> {
  let raw: unknown;
  try {
    raw = await response.json();
  } catch {
    raw = null;
  }

  const parsed = apiErrorSchema.safeParse(raw);
  if (parsed.success) {
    return new ApiRequestError(
      response.status,
      parsed.data.code,
      parsed.data.details ?? [],
    );
  }

  const fallbackCode: ApiErrorCode =
    response.status === 401
      ? 'UNAUTHORIZED'
      : response.status === 403
        ? 'FORBIDDEN'
        : response.status === 404
          ? 'NOT_FOUND'
          : response.status === 429
            ? 'RATE_LIMITED'
            : response.status >= 500
              ? 'INTERNAL_ERROR'
              : 'BAD_REQUEST';

  return new ApiRequestError(response.status, fallbackCode);
}

async function requestJson<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    schema?: z.ZodType<T>;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const { method = 'GET', body, schema, signal } = options;
  const response = await fetch(path, {
    method,
    credentials: 'include',
    signal,
    headers:
      body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (!schema || response.status === 204) {
    return undefined as T;
  }

  const json: unknown = await response.json();
  return schema.parse(json);
}

export async function fetchWorkspaces(
  options: { signal?: AbortSignal } = {},
): Promise<WorkspaceSummary[]> {
  const data = await requestJson('/api/workspaces', {
    schema: workspacesResponseSchema,
    signal: options.signal,
  });
  return data.workspaces;
}

export async function createWorkspace(
  input: CreateWorkspaceInput,
): Promise<WorkspaceSummary> {
  return requestJson('/api/workspaces', {
    method: 'POST',
    body: z.encode(createWorkspaceInputSchema, input),
    schema: workspaceSummarySchema,
  });
}

export async function fetchWallets(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<Wallet[]> {
  const data = await requestJson(`/api/workspaces/${workspaceId}/wallets`, {
    schema: walletsResponseSchema,
    signal: options.signal,
  });
  return data.wallets;
}

const walletsPath = (workspaceId: string) =>
  `/api/workspaces/${workspaceId}/wallets`;

export async function createWallet(
  workspaceId: string,
  input: CreateWalletInput,
): Promise<Wallet> {
  return requestJson(walletsPath(workspaceId), {
    method: 'POST',
    body: z.encode(createWalletInputSchema, input),
    schema: walletSchema,
  });
}

export async function updateWallet(
  workspaceId: string,
  walletId: string,
  input: UpdateWalletInput,
): Promise<Wallet> {
  return requestJson(`${walletsPath(workspaceId)}/${walletId}`, {
    method: 'PATCH',
    body: z.encode(updateWalletInputSchema, input),
    schema: walletSchema,
  });
}

export async function fetchWalletArchivePreview(
  workspaceId: string,
  walletId: string,
  options: { signal?: AbortSignal } = {},
): Promise<WalletArchivePreview> {
  return requestJson(`${walletsPath(workspaceId)}/${walletId}/archive`, {
    schema: walletArchivePreviewSchema,
    signal: options.signal,
  });
}

export async function archiveWallet(
  workspaceId: string,
  walletId: string,
  shown: WalletArchiveInput,
): Promise<WalletArchiveResult> {
  return requestJson(`${walletsPath(workspaceId)}/${walletId}/archive`, {
    method: 'POST',
    body: shown,
    schema: walletArchiveResultSchema,
  });
}

export async function restoreWallet(
  workspaceId: string,
  walletId: string,
): Promise<Wallet> {
  return requestJson(`${walletsPath(workspaceId)}/${walletId}/restore`, {
    method: 'POST',
    schema: walletSchema,
  });
}

export async function reorderWallets(
  workspaceId: string,
  ids: string[],
): Promise<Wallet[]> {
  const data = await requestJson(`${walletsPath(workspaceId)}/order`, {
    method: 'PUT',
    body: { ids },
    schema: walletsResponseSchema,
  });
  return data.wallets;
}

export async function fetchMerchantRules(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<MerchantRule[]> {
  const data = await requestJson(
    `/api/workspaces/${workspaceId}/merchant-rules`,
    { schema: merchantRulesResponseSchema, signal: options.signal },
  );
  return data.rules;
}

export async function fetchCategories(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<Category[]> {
  const data = await requestJson(`/api/workspaces/${workspaceId}/categories`, {
    schema: categoriesResponseSchema,
    signal: options.signal,
  });
  return data.categories;
}

export async function createCategory(
  workspaceId: string,
  input: CreateCategoryInput,
): Promise<Category> {
  return requestJson(`/api/workspaces/${workspaceId}/categories`, {
    method: 'POST',
    body: z.encode(createCategoryInputSchema, input),
    schema: categorySchema,
  });
}

export async function fetchTransactions(
  workspaceId: string,
  filter: TransactionFilter = {},
  options: { signal?: AbortSignal } = {},
): Promise<TransactionList> {
  const params = new URLSearchParams();
  if (filter.kind) params.set('kind', filter.kind);
  if (filter.walletId) params.set('walletId', filter.walletId);
  if (filter.categoryId) params.set('categoryId', filter.categoryId);
  if (filter.from) params.set('from', filter.from);
  if (filter.to) params.set('to', filter.to);

  const query = params.toString();
  const path = query
    ? `/api/workspaces/${workspaceId}/transactions?${query}`
    : `/api/workspaces/${workspaceId}/transactions`;

  return requestJson(path, {
    schema: transactionListSchema,
    signal: options.signal,
  });
}

export async function fetchTransaction(
  workspaceId: string,
  transactionId: string,
  options: { signal?: AbortSignal } = {},
): Promise<Transaction> {
  return requestJson(
    `/api/workspaces/${workspaceId}/transactions/${transactionId}`,
    { schema: transactionSchema, signal: options.signal },
  );
}

export async function createTransaction(
  workspaceId: string,
  input: CreateTransactionInput,
): Promise<Transaction> {
  const wire = z.encode(createTransactionInputSchema, input);
  return requestJson(`/api/workspaces/${workspaceId}/transactions`, {
    method: 'POST',
    body: wire,
    schema: transactionSchema,
  });
}

export async function replaceTransaction(
  workspaceId: string,
  transactionId: string,
  input: UpdateTransactionInput,
): Promise<Transaction> {
  const wire = z.encode(updateTransactionInputSchema, input);
  return requestJson(
    `/api/workspaces/${workspaceId}/transactions/${transactionId}`,
    {
      method: 'PUT',
      body: wire,
      schema: transactionSchema,
    },
  );
}

export async function softDeleteTransaction(
  workspaceId: string,
  transactionId: string,
): Promise<void> {
  await requestJson(
    `/api/workspaces/${workspaceId}/transactions/${transactionId}`,
    { method: 'DELETE' },
  );
}

export async function undoTransaction(
  workspaceId: string,
  transactionId: string,
): Promise<Transaction> {
  return requestJson(
    `/api/workspaces/${workspaceId}/transactions/${transactionId}/undo`,
    {
      method: 'POST',
      schema: transactionSchema,
    },
  );
}

export async function fetchOverview(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<Overview> {
  return requestJson(`/api/workspaces/${workspaceId}/overview`, {
    schema: overviewSchema,
    signal: options.signal,
  });
}

export async function fetchGettingStarted(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<GettingStarted> {
  return requestJson(
    `/api/workspaces/${workspaceId}/overview/getting-started`,
    { schema: gettingStartedSchema, signal: options.signal },
  );
}

export async function fetchOverviewInsights(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<OverviewInsights> {
  return requestJson(`/api/workspaces/${workspaceId}/overview/insights`, {
    schema: overviewInsightsSchema,
    signal: options.signal,
  });
}

export async function fetchQuickAddFigures(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<QuickAddFigures> {
  return requestJson(
    `/api/workspaces/${workspaceId}/quick-add/parses/figures`,
    { schema: quickAddFiguresSchema, signal: options.signal },
  );
}

export async function parseQuickAdd(
  workspaceId: string,
  text: string,
  options: { signal?: AbortSignal } = {},
): Promise<QuickAddParse> {
  return requestJson(`/api/workspaces/${workspaceId}/quick-add/parses`, {
    method: 'POST',
    body: { text },
    schema: quickAddParseSchema,
    signal: options.signal,
  });
}

/** How long a quick-add write waits before it counts as unanswered. */
export const QUICK_ADD_WRITE_TIMEOUT_MS = 20_000;

export async function saveQuickAdd(
  workspaceId: string,
  parseId: string,
  input: SaveQuickAddInput,
): Promise<Transaction[]> {
  const data = await requestJson(
    `/api/workspaces/${workspaceId}/quick-add/parses/${parseId}/save`,
    {
      method: 'POST',
      body: z.encode(saveQuickAddInputSchema, input),
      schema: savedQuickAddSchema,
      signal: AbortSignal.timeout(QUICK_ADD_WRITE_TIMEOUT_MS),
    },
  );
  return data.transactions;
}

export async function undoQuickAdd(
  workspaceId: string,
  parseId: string,
): Promise<void> {
  await requestJson(
    `/api/workspaces/${workspaceId}/quick-add/parses/${parseId}/undo`,
    {
      method: 'POST',
      signal: AbortSignal.timeout(QUICK_ADD_WRITE_TIMEOUT_MS),
    },
  );
}

/** The items that wait for a confirmation, newest first. */
export async function fetchPendingItems(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<PendingListItem[]> {
  const timeout = AbortSignal.timeout(QUICK_ADD_WRITE_TIMEOUT_MS);
  const data = await requestJson(
    `/api/workspaces/${workspaceId}/quick-add/parses/pending`,
    {
      schema: pendingItemsResponseSchema,
      signal: options.signal
        ? AbortSignal.any([options.signal, timeout])
        : timeout,
    },
  );
  return data.items;
}

export async function confirmPendingItem(
  workspaceId: string,
  parseId: string,
  index: number,
  input: ConfirmPendingItemInput,
): Promise<Transaction[]> {
  const data = await requestJson(
    `/api/workspaces/${workspaceId}/quick-add/parses/${parseId}/pending/${index}/confirm`,
    {
      method: 'POST',
      body: z.encode(confirmPendingItemInputSchema, input),
      schema: savedQuickAddSchema,
      signal: AbortSignal.timeout(QUICK_ADD_WRITE_TIMEOUT_MS),
    },
  );
  return data.transactions;
}

export async function discardPendingItem(
  workspaceId: string,
  parseId: string,
  index: number,
): Promise<void> {
  await requestJson(
    `/api/workspaces/${workspaceId}/quick-add/parses/${parseId}/pending/${index}`,
    {
      method: 'DELETE',
      signal: AbortSignal.timeout(QUICK_ADD_WRITE_TIMEOUT_MS),
    },
  );
}

/** How long a read or write of provider profiles waits for an answer. */
export const AI_PROVIDER_TIMEOUT_MS = 20_000;
// A connection test waits for the provider, then answers.
const AI_TEST_MARGIN_MS = 10_000;

const aiProvidersPath = (workspaceId: string) =>
  `/api/workspaces/${workspaceId}/ai-providers`;

export async function fetchAiProviders(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<AiProvider[]> {
  const timeout = AbortSignal.timeout(AI_PROVIDER_TIMEOUT_MS);
  const data = await requestJson(aiProvidersPath(workspaceId), {
    schema: aiProvidersSchema,
    signal: options.signal
      ? AbortSignal.any([options.signal, timeout])
      : timeout,
  });
  return data.providers;
}

// The calls below that carry a key are plain functions, never a TanStack
// mutation, which would keep its variables in the mutation cache.

export async function createAiProvider(
  workspaceId: string,
  input: CreateAiProviderInput,
): Promise<AiProvider> {
  return requestJson(aiProvidersPath(workspaceId), {
    method: 'POST',
    body: input,
    schema: aiProviderSchema,
    signal: AbortSignal.timeout(AI_PROVIDER_TIMEOUT_MS),
  });
}

/** Without `apiKey`, the stored key stays. */
export async function updateAiProvider(
  workspaceId: string,
  providerId: string,
  input: UpdateAiProviderInput,
): Promise<AiProvider> {
  return requestJson(`${aiProvidersPath(workspaceId)}/${providerId}`, {
    method: 'PUT',
    body: input,
    schema: aiProviderSchema,
    signal: AbortSignal.timeout(AI_PROVIDER_TIMEOUT_MS),
  });
}

export async function deleteAiProvider(
  workspaceId: string,
  providerId: string,
): Promise<void> {
  await requestJson(`${aiProvidersPath(workspaceId)}/${providerId}`, {
    method: 'DELETE',
    signal: AbortSignal.timeout(AI_PROVIDER_TIMEOUT_MS),
  });
}

/** `ids` is every profile, in the new order of the chain. */
export async function reorderAiProviders(
  workspaceId: string,
  ids: readonly string[],
): Promise<AiProvider[]> {
  const data = await requestJson(`${aiProvidersPath(workspaceId)}/order`, {
    method: 'PUT',
    body: { ids },
    schema: aiProvidersSchema,
    signal: AbortSignal.timeout(AI_PROVIDER_TIMEOUT_MS),
  });
  return data.providers;
}

/** Tests settings that are not saved, with the key that was typed. */
export async function testAiProviderDraft(
  workspaceId: string,
  input: CreateAiProviderInput,
): Promise<AiProviderTest> {
  return requestJson(`${aiProvidersPath(workspaceId)}/test`, {
    method: 'POST',
    body: input,
    schema: aiProviderTestSchema,
    signal: AbortSignal.timeout(input.timeoutMs + AI_TEST_MARGIN_MS),
  });
}

/** Tests a saved profile with its stored key. */
export async function testAiProvider(
  workspaceId: string,
  providerId: string,
  timeoutMs: number,
): Promise<AiProviderTest> {
  return requestJson(`${aiProvidersPath(workspaceId)}/${providerId}/test`, {
    method: 'POST',
    schema: aiProviderTestSchema,
    signal: AbortSignal.timeout(timeoutMs + AI_TEST_MARGIN_MS),
  });
}

function budgetPath(workspaceId: string, tail = ''): string {
  return `/api/workspaces/${workspaceId}/budget${tail}`;
}

export async function fetchBudget(
  workspaceId: string,
  options: { periodStart?: string; signal?: AbortSignal } = {},
): Promise<BudgetView> {
  const query = options.periodStart
    ? `?periodStart=${encodeURIComponent(options.periodStart)}`
    : '';
  return requestJson(budgetPath(workspaceId, query), {
    schema: budgetViewSchema,
    signal: options.signal,
  });
}

export async function setupBudget(
  workspaceId: string,
  input: BudgetSetup,
): Promise<BudgetView> {
  const body = {
    method: input.method,
    income: input.income.toString(),
    startDay: input.startDay,
  };
  return requestJson(budgetPath(workspaceId), {
    method: 'POST',
    body,
    schema: budgetViewSchema,
  });
}

export async function updateBudgetPlan(
  workspaceId: string,
  input: BudgetPlanUpdate,
): Promise<BudgetView> {
  return requestJson(budgetPath(workspaceId), {
    method: 'PATCH',
    body: {
      ...(input.method !== undefined && { method: input.method }),
      ...(input.income !== undefined && { income: input.income.toString() }),
    },
    schema: budgetViewSchema,
  });
}

export async function changeBudgetStartDay(
  workspaceId: string,
  input: BudgetStartDayChange,
): Promise<BudgetView> {
  return requestJson(budgetPath(workspaceId, '/start-day'), {
    method: 'POST',
    body: { startDay: input.startDay },
    schema: budgetViewSchema,
  });
}

export async function createBudgetBucket(
  workspaceId: string,
  input: BudgetBucketCreate,
): Promise<BudgetView> {
  return requestJson(budgetPath(workspaceId, '/buckets'), {
    method: 'POST',
    body: {
      name: input.name,
      limit: input.limit.toString(),
      ...(input.parentId !== undefined && { parentId: input.parentId }),
      ...(input.role !== undefined && { role: input.role }),
    },
    schema: budgetViewSchema,
  });
}

export async function updateBudgetBucket(
  workspaceId: string,
  bucketId: string,
  input: BudgetBucketUpdate,
): Promise<BudgetView> {
  return requestJson(budgetPath(workspaceId, `/buckets/${bucketId}`), {
    method: 'PATCH',
    body: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.limit !== undefined && { limit: input.limit.toString() }),
      ...(input.expectedLimit !== undefined && {
        expectedLimit: input.expectedLimit.toString(),
      }),
    },
    schema: budgetViewSchema,
  });
}

/** Every jar share at once, because together they are the whole income. */
export async function updateBudgetShares(
  workspaceId: string,
  shares: readonly { bucketId: string; shareBps: number }[],
): Promise<BudgetView> {
  return requestJson(budgetPath(workspaceId, '/shares'), {
    method: 'PUT',
    body: { shares: shares.map((share) => ({ ...share })) },
    schema: budgetViewSchema,
  });
}

export async function deleteBudgetBucket(
  workspaceId: string,
  bucketId: string,
): Promise<BudgetView> {
  return requestJson(budgetPath(workspaceId, `/buckets/${bucketId}`), {
    method: 'DELETE',
    schema: budgetViewSchema,
  });
}

export async function setBudgetMapping(
  workspaceId: string,
  categoryId: string,
  bucketId: string | null,
): Promise<BudgetView> {
  return requestJson(budgetPath(workspaceId, `/mapping/${categoryId}`), {
    method: 'PUT',
    body: { bucketId },
    schema: budgetViewSchema,
  });
}

export async function coverBudgetBucket(
  workspaceId: string,
  input: BudgetCover,
): Promise<BudgetView> {
  return requestJson(budgetPath(workspaceId, '/cover'), {
    method: 'POST',
    body: {
      expectedRevision: input.expectedRevision,
      bucketId: input.bucketId,
      sourceBucketId: input.sourceBucketId,
      periodStart: input.periodStart,
      amount: input.amount.toString(),
      expectedBucketLimit: input.expectedBucketLimit.toString(),
      expectedSourceLimit: input.expectedSourceLimit.toString(),
    },
    schema: budgetViewSchema,
  });
}

export async function fetchBudgetAutomation(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<BudgetAutomation> {
  return requestJson(budgetPath(workspaceId, '/automation'), {
    schema: budgetAutomationSchema,
    signal: options.signal,
  });
}

/** Sends only the switches that are given, so no other one is put back. */
export async function updateBudgetAutomation(
  workspaceId: string,
  input: BudgetAutomationUpdate,
): Promise<BudgetAutomation> {
  return requestJson(budgetPath(workspaceId, '/automation'), {
    method: 'PATCH',
    body: {
      ...(input.splitOnPayday !== undefined && {
        splitOnPayday: input.splitOnPayday,
      }),
      ...(input.suggestLeftover !== undefined && {
        suggestLeftover: input.suggestLeftover,
      }),
    },
    schema: budgetAutomationSchema,
  });
}

export async function moveBudgetLeftover(
  workspaceId: string,
  input: BudgetLeftoverMove,
): Promise<BudgetAutomation> {
  return requestJson(budgetPath(workspaceId, '/leftover'), {
    method: 'POST',
    body: {
      periodStart: input.periodStart,
      amount: input.amount.toString(),
      walletId: input.walletId,
      toWalletId: input.toWalletId,
    },
    schema: budgetAutomationSchema,
  });
}

export async function closeBudgetPeriod(
  workspaceId: string,
  periodStart: string,
): Promise<BudgetView> {
  return requestJson(budgetPath(workspaceId, '/close'), {
    method: 'POST',
    body: { periodStart },
    schema: budgetViewSchema,
  });
}

/** How long a read or write of recurring rules waits for an answer. */
export const RECURRING_RULE_TIMEOUT_MS = 20_000;

const recurringRulesPath = (workspaceId: string, tail = '') =>
  `/api/workspaces/${workspaceId}/recurring-rules${tail}`;

export async function fetchRecurringRules(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<RecurringRule[]> {
  const timeout = AbortSignal.timeout(RECURRING_RULE_TIMEOUT_MS);
  const data = await requestJson(recurringRulesPath(workspaceId), {
    schema: recurringRuleListSchema,
    signal: options.signal
      ? AbortSignal.any([options.signal, timeout])
      : timeout,
  });
  return data.rules;
}

export async function createRecurringRule(
  workspaceId: string,
  input: CreateRecurringRuleInput,
): Promise<RecurringRule> {
  return requestJson(recurringRulesPath(workspaceId), {
    method: 'POST',
    body: z.encode(createRecurringRuleInputSchema, input),
    schema: recurringRuleSchema,
    signal: AbortSignal.timeout(RECURRING_RULE_TIMEOUT_MS),
  });
}

/** Only the fields in `input` change; null clears a title or a note. */
export async function updateRecurringRule(
  workspaceId: string,
  ruleId: string,
  input: UpdateRecurringRuleInput,
): Promise<RecurringRule> {
  return requestJson(recurringRulesPath(workspaceId, `/${ruleId}`), {
    method: 'PATCH',
    body: z.encode(updateRecurringRuleInputSchema, input),
    schema: recurringRuleSchema,
    signal: AbortSignal.timeout(RECURRING_RULE_TIMEOUT_MS),
  });
}

export async function pauseRecurringRule(
  workspaceId: string,
  ruleId: string,
): Promise<RecurringRule> {
  return requestJson(recurringRulesPath(workspaceId, `/${ruleId}/pause`), {
    method: 'POST',
    schema: recurringRuleSchema,
    signal: AbortSignal.timeout(RECURRING_RULE_TIMEOUT_MS),
  });
}

export async function resumeRecurringRule(
  workspaceId: string,
  ruleId: string,
): Promise<RecurringRule> {
  return requestJson(recurringRulesPath(workspaceId, `/${ruleId}/resume`), {
    method: 'POST',
    schema: recurringRuleSchema,
    signal: AbortSignal.timeout(RECURRING_RULE_TIMEOUT_MS),
  });
}

export async function deleteRecurringRule(
  workspaceId: string,
  ruleId: string,
): Promise<void> {
  await requestJson(recurringRulesPath(workspaceId, `/${ruleId}`), {
    method: 'DELETE',
    signal: AbortSignal.timeout(RECURRING_RULE_TIMEOUT_MS),
  });
}

/** How long a read or write of debts waits for an answer. */
export const DEBTS_TIMEOUT_MS = 20_000;

const debtsPath = (workspaceId: string, tail = '') =>
  `/api/workspaces/${workspaceId}/debts${tail}`;

export async function fetchDebts(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<DebtsView> {
  const timeout = AbortSignal.timeout(DEBTS_TIMEOUT_MS);
  return requestJson(debtsPath(workspaceId), {
    schema: debtsViewSchema,
    signal: options.signal
      ? AbortSignal.any([options.signal, timeout])
      : timeout,
  });
}

export async function createDebt(
  workspaceId: string,
  input: CreateDebtInput,
): Promise<DebtsView> {
  return requestJson(debtsPath(workspaceId), {
    method: 'POST',
    body: z.encode(createDebtInputSchema, input),
    schema: debtsViewSchema,
    signal: AbortSignal.timeout(DEBTS_TIMEOUT_MS),
  });
}

/** Only the fields in `input` change; `owed` states what is owed today. */
export async function updateDebt(
  workspaceId: string,
  debtId: string,
  input: UpdateDebtInput,
): Promise<DebtsView> {
  return requestJson(debtsPath(workspaceId, `/${debtId}`), {
    method: 'PATCH',
    body: z.encode(updateDebtInputSchema, input),
    schema: debtsViewSchema,
    signal: AbortSignal.timeout(DEBTS_TIMEOUT_MS),
  });
}

export async function deleteDebt(
  workspaceId: string,
  debtId: string,
): Promise<void> {
  await requestJson(debtsPath(workspaceId, `/${debtId}`), {
    method: 'DELETE',
    signal: AbortSignal.timeout(DEBTS_TIMEOUT_MS),
  });
}

/** Records one payment as one transaction. */
export async function payDebt(
  workspaceId: string,
  debtId: string,
  input: DebtPaymentInput,
): Promise<DebtsView> {
  return requestJson(debtsPath(workspaceId, `/${debtId}/payments`), {
    method: 'POST',
    body: z.encode(debtPaymentInputSchema, input),
    schema: debtsViewSchema,
    signal: AbortSignal.timeout(DEBTS_TIMEOUT_MS),
  });
}

/** Replaces the whole payment schedule of a debt; an empty list clears it. */
export async function setDebtSchedule(
  workspaceId: string,
  debtId: string,
  input: DebtScheduleInput,
): Promise<DebtsView> {
  return requestJson(debtsPath(workspaceId, `/${debtId}/schedule`), {
    method: 'PUT',
    body: z.encode(debtScheduleInputSchema, input),
    schema: debtsViewSchema,
    signal: AbortSignal.timeout(DEBTS_TIMEOUT_MS),
  });
}

/** A Trả sau purchase in installments, in one write (ADR-077). */
export async function buyOnDebt(
  workspaceId: string,
  debtId: string,
  input: DebtPurchaseInput,
): Promise<DebtsView> {
  return requestJson(debtsPath(workspaceId, `/${debtId}/purchases`), {
    method: 'POST',
    body: z.encode(debtPurchaseInputSchema, input),
    schema: debtsViewSchema,
    signal: AbortSignal.timeout(DEBTS_TIMEOUT_MS),
  });
}

export async function setDebtPlan(
  workspaceId: string,
  input: DebtPlanInput,
): Promise<DebtsView> {
  return requestJson(debtsPath(workspaceId, '/plan'), {
    method: 'PUT',
    body: z.encode(debtPlanInputSchema, input),
    schema: debtsViewSchema,
    signal: AbortSignal.timeout(DEBTS_TIMEOUT_MS),
  });
}

/** How long a read or write of notifications waits for an answer. */
export const NOTIFICATIONS_TIMEOUT_MS = 20_000;

const workspacePath = (workspaceId: string, tail: string) =>
  `/api/workspaces/${workspaceId}${tail}`;

export async function fetchNotifications(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<NotificationList> {
  const timeout = AbortSignal.timeout(NOTIFICATIONS_TIMEOUT_MS);
  return requestJson(workspacePath(workspaceId, '/notifications'), {
    schema: notificationListSchema,
    signal: options.signal
      ? AbortSignal.any([options.signal, timeout])
      : timeout,
  });
}

/** Marks every notification of this member read, and answers the list. */
export async function markNotificationsRead(
  workspaceId: string,
): Promise<NotificationList> {
  return requestJson(workspacePath(workspaceId, '/notifications/read'), {
    method: 'POST',
    schema: notificationListSchema,
    signal: AbortSignal.timeout(NOTIFICATIONS_TIMEOUT_MS),
  });
}

export async function fetchNotificationSettings(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<NotificationSettings> {
  const timeout = AbortSignal.timeout(NOTIFICATIONS_TIMEOUT_MS);
  return requestJson(workspacePath(workspaceId, '/notification-settings'), {
    schema: notificationSettingsSchema,
    signal: options.signal
      ? AbortSignal.any([options.signal, timeout])
      : timeout,
  });
}

export async function setNotificationSetting(
  workspaceId: string,
  type: NotificationType,
  input: UpdateNotificationSettingInput,
): Promise<NotificationSettings> {
  return requestJson(
    workspacePath(workspaceId, `/notification-settings/${type}`),
    {
      method: 'PUT',
      body: input,
      schema: notificationSettingsSchema,
      signal: AbortSignal.timeout(NOTIFICATIONS_TIMEOUT_MS),
    },
  );
}

/** How long a read or write of goals waits for an answer. */
export const GOALS_TIMEOUT_MS = 20_000;

const goalsPath = (workspaceId: string, tail = '') =>
  `/api/workspaces/${workspaceId}/goals${tail}`;

export async function fetchGoals(
  workspaceId: string,
  options: { signal?: AbortSignal } = {},
): Promise<GoalsView> {
  const timeout = AbortSignal.timeout(GOALS_TIMEOUT_MS);
  return requestJson(goalsPath(workspaceId), {
    schema: goalsViewSchema,
    signal: options.signal
      ? AbortSignal.any([options.signal, timeout])
      : timeout,
  });
}

export async function createGoal(
  workspaceId: string,
  input: CreateGoalInput,
): Promise<GoalsView> {
  return requestJson(goalsPath(workspaceId), {
    method: 'POST',
    body: z.encode(createGoalInputSchema, input),
    schema: goalsViewSchema,
    signal: AbortSignal.timeout(GOALS_TIMEOUT_MS),
  });
}

/** Only the fields in `input` change; `auto: null` forgets it. */
export async function updateGoal(
  workspaceId: string,
  goalId: string,
  input: UpdateGoalInput,
): Promise<GoalsView> {
  return requestJson(goalsPath(workspaceId, `/${goalId}`), {
    method: 'PATCH',
    body: z.encode(updateGoalInputSchema, input),
    schema: goalsViewSchema,
    signal: AbortSignal.timeout(GOALS_TIMEOUT_MS),
  });
}

export async function deleteGoal(
  workspaceId: string,
  goalId: string,
): Promise<void> {
  await requestJson(goalsPath(workspaceId, `/${goalId}`), {
    method: 'DELETE',
    signal: AbortSignal.timeout(GOALS_TIMEOUT_MS),
  });
}

/** Records one transfer into or out of a goal. */
export async function contributeToGoal(
  workspaceId: string,
  goalId: string,
  input: GoalContributionInput,
): Promise<GoalsView> {
  return requestJson(goalsPath(workspaceId, `/${goalId}/contributions`), {
    method: 'POST',
    body: z.encode(goalContributionInputSchema, input),
    schema: goalsViewSchema,
    signal: AbortSignal.timeout(GOALS_TIMEOUT_MS),
  });
}

export type BudgetMethodName = BudgetMethod;
