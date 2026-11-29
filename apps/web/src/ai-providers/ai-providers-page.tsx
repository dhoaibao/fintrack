/** Screen S07: S-AI-Desktop and S-AI-Mobile, as ADR-020 reads them. */
import { MAX_AI_PROVIDERS, type AiProvider } from '@fintrack/shared';
import { Button, Skeleton } from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { ChevronLeft, Plus, Sparkle } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  reorderAiProviders,
  testAiProvider,
  updateAiProvider,
} from '../lib/api.js';
import { useActiveWorkspace } from '../lib/workspace.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { Chain, ChainNote } from './chain.js';
import { describeNextInLine, GONE } from './copy.js';
import { describeOrderError, describeRowError } from './errors.js';
import { FigureCards, FiguresLoading } from './figures.js';
import { inOrder } from './order.js';
import { AI_PROVIDERS_PATH, type AiProvidersSearch } from './path.js';
import { ProviderForm } from './provider-form.js';
import {
  CompactProviderList,
  FailureNotice,
  firstFailing,
  ProviderList,
} from './provider-list.js';
import { useAiFiguresQuery, useAiProvidersQuery } from './queries.js';
import { useProviderWrites } from './use-provider-writes.js';

const TITLE = 'Nhà cung cấp AI';
const DESCRIPTION =
  'Dùng API key của bạn để AI hiểu câu nhập nhanh. Hỗ trợ 3 chuẩn: OpenAI-compatible, Anthropic Messages và Google Gemini.';
const LOAD_FAILED = 'Không tải được danh sách nhà cung cấp.';
const FIGURES_FAILED = 'Không tải được số liệu của tháng.';
const FULL_LIST = `Tối đa ${MAX_AI_PROVIDERS} nhà cung cấp`;

function Alert({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-lg bg-danger-bg px-4 py-3 text-small font-semibold text-danger-fg"
    >
      <span className="min-w-0 break-words">{message}</span>
      {onRetry ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          className="shrink-0 max-lg:h-11"
        >
          Thử lại
        </Button>
      ) : null}
    </div>
  );
}

function Loading() {
  return (
    <div role="status" aria-label="Đang tải" className="flex flex-col gap-3">
      <Skeleton className="h-36 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
    </div>
  );
}

export function AiProvidersPage() {
  const { userId, workspaceId, isError, refetch } = useActiveWorkspace();
  if (userId && workspaceId) {
    return (
      <AiProviders
        key={workspaceId}
        userId={userId}
        workspaceId={workspaceId}
      />
    );
  }
  return (
    <div className="pt-4">
      {isError ? (
        <Alert message={LOAD_FAILED} onRetry={() => void refetch()} />
      ) : (
        <Loading />
      )}
    </div>
  );
}

function AiProviders({
  userId,
  workspaceId,
}: {
  userId: string;
  workspaceId: string;
}) {
  const isMobile = useIsMobileViewport();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  const { provider: target } = useSearch({
    strict: false,
  }) as AiProvidersSearch;
  const query = useAiProvidersQuery(workspaceId);
  const figures = useAiFiguresQuery(workspaceId);
  const writes = useProviderWrites(userId, workspaceId);
  const [notice, setNotice] = useState<string | null>(null);
  // The order that was dropped, until the list has been read again.
  const [order, setOrder] = useState<string[] | null>(null);
  const [testing, setTesting] = useState<ReadonlySet<string>>(new Set());
  const testingNow = useRef(new Set<string>());
  // Whether closing the form can go back to the list that opened it.
  const openedHere = useRef(false);
  const closing = useRef(false);
  const deletedHere = useRef(new Set<string>());

  const loaded = query.data;
  const providers = order && loaded ? inOrder(loaded, order) : (loaded ?? []);
  const full = providers.length >= MAX_AI_PROVIDERS;
  const missing =
    target !== undefined &&
    target !== 'new' &&
    loaded !== undefined &&
    !loaded.some(({ id }) => id === target);

  function openForm(next: string) {
    setNotice(null);
    if (target === undefined) openedHere.current = true;
    void navigate({
      to: AI_PROVIDERS_PATH,
      search: { provider: next },
      replace: target !== undefined,
    });
  }

  function closeForm() {
    // Two things can ask at once, and going back twice would leave the screen.
    if (target === undefined || closing.current) return;
    closing.current = true;
    if (openedHere.current) router.history.back();
    else {
      void navigate({ to: AI_PROVIDERS_PATH, search: {}, replace: true });
    }
  }

  useEffect(() => {
    closing.current = false;
    if (target === undefined) openedHere.current = false;
  }, [target]);

  const closeMissing = useEffectEvent(() => {
    // Not for a delete from this screen, which is why it is missing.
    if (target && !deletedHere.current.has(target)) setNotice(GONE);
    closeForm();
  });
  useEffect(() => {
    if (missing) closeMissing();
  }, [missing]);

  async function reorder(ids: string[]) {
    setNotice(null);
    setOrder(ids);
    const outcome = await writes.write(async () => {
      const list = await reorderAiProviders(workspaceId, ids);
      queryClient.setQueryData(writes.queryKey, list);
    });
    setOrder(null);
    if (outcome && !outcome.ok) setNotice(describeOrderError(outcome.cause));
  }

  async function toggle(provider: AiProvider) {
    setNotice(null);
    const outcome = await writes.write(async () => {
      const saved = await updateAiProvider(workspaceId, provider.id, {
        protocol: provider.protocol,
        name: provider.name,
        baseUrl: provider.baseUrl,
        model: provider.model,
        temperature: provider.temperature,
        timeoutMs: provider.timeoutMs,
        enabled: !provider.enabled,
      });
      // An open form of this profile follows it, too.
      writes.keep(saved);
    });
    if (outcome && !outcome.ok) {
      setNotice(describeRowError(outcome.cause, provider.name));
    }
  }

  async function test(provider: AiProvider) {
    if (testingNow.current.has(provider.id)) return;
    testingNow.current.add(provider.id);
    setTesting(new Set(testingNow.current));
    setNotice(null);
    try {
      await testAiProvider(workspaceId, provider.id, provider.timeoutMs);
    } catch (cause) {
      setNotice(describeRowError(cause, provider.name));
    }
    // The outcome is the last call of the profile, which the list holds.
    await writes.reload();
    testingNow.current.delete(provider.id);
    setTesting(new Set(testingNow.current));
  }

  const failing = firstFailing(providers);
  const alerts = (
    <>
      {query.isError ? (
        <Alert message={LOAD_FAILED} onRetry={() => void query.refetch()} />
      ) : null}
      {notice ? <Alert message={notice} /> : null}
    </>
  );
  const failureNotice = failing ? (
    <FailureNotice
      provider={failing}
      next={describeNextInLine(providers, failing)}
      busy={writes.busy}
      compact={isMobile}
      onFix={({ id }) => openForm(id)}
    />
  ) : null;
  // Apart from the list: a slow or a failed read of these holds nothing up.
  const monthFigures = (
    <>
      {figures.isError ? (
        <Alert
          message={FIGURES_FAILED}
          onRetry={() => void figures.refetch()}
        />
      ) : null}
      {figures.data ? <FigureCards figures={figures.data} /> : null}
      {figures.isPending ? <FiguresLoading /> : null}
    </>
  );
  const chain = (
    <Chain
      providers={providers}
      disabled={writes.busy}
      compact={isMobile}
      onReorder={(ids) => void reorder(ids)}
    />
  );
  const edited = providers.find(({ id }) => id === target) ?? null;
  const form =
    loaded && target !== undefined && (target === 'new' || edited) ? (
      // The key makes each profile's form its own, with nothing typed in it.
      <ProviderForm
        key={target}
        workspaceId={workspaceId}
        stored={edited}
        writes={writes}
        compact={isMobile}
        onClose={closeForm}
        onDeleting={(id) => deletedHere.current.add(id)}
      />
    ) : null;

  if (isMobile) {
    if (form) return form;
    return (
      // S-AI-Mobile.dc.html:18-24.
      <div className="flex flex-col gap-3.5">
        <header className="flex items-center gap-2.5 pt-2 pb-1">
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label="Quay lại"
            onClick={() => {
              if (router.history.canGoBack()) router.history.back();
              else void navigate({ to: '/' });
            }}
            className="size-11 bg-card"
          >
            <ChevronLeft aria-hidden="true" strokeWidth={2.4} />
          </Button>
          <h1 className="flex-1 text-[17px] font-bold">{TITLE}</h1>
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label="Thêm nhà cung cấp"
            title={full ? FULL_LIST : undefined}
            disabled={!loaded || full || writes.busy}
            onClick={() => openForm('new')}
            className="size-11 bg-card"
          >
            <Plus aria-hidden="true" strokeWidth={2} />
          </Button>
        </header>
        {alerts}
        {query.isPending ? <Loading /> : null}
        {loaded ? (
          <>
            <div className="flex items-center justify-between gap-3 px-1 pt-1.5">
              <h2 className="text-h3 font-bold tracking-[-0.02em]">
                Thứ tự dự phòng
              </h2>
              <span className="text-small text-ink-600">Giữ và kéo</span>
            </div>
            {chain}
            <div className="px-1">
              <ChainNote />
            </div>
            <h2 className="px-1 pt-1.5 text-h3 font-bold tracking-[-0.02em]">
              Đã thêm
            </h2>
            <CompactProviderList
              providers={providers}
              busy={writes.busy}
              onEdit={({ id }) => openForm(id)}
            />
            {full ? (
              <p className="px-1 text-small text-ink-600">{FULL_LIST}</p>
            ) : null}
            {failureNotice}
            {monthFigures}
          </>
        ) : null}
      </div>
    );
  }

  return (
    // S-AI-Desktop.dc.html:23-63.
    <div className="grid grid-cols-12 gap-5">
      <nav
        aria-label="Cài đặt"
        className="col-span-3 flex flex-col gap-0.5 self-start rounded-xl bg-card p-3"
      >
        <span className="px-3.5 pt-2.5 pb-2 text-small font-semibold text-ink-500">
          Cài đặt
        </span>
        {/* The other sections of the canvas show once they exist. */}
        <span
          aria-current="page"
          className="flex h-12 items-center gap-3 rounded-md bg-ink-900 px-3.5 text-body-sm font-semibold text-card"
        >
          <Sparkle aria-hidden="true" className="size-4.5" strokeWidth={2} />
          {TITLE}
        </span>
      </nav>
      <div className="col-span-9 flex min-w-0 flex-col gap-5">
        <header className="flex items-end justify-between gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-h2 font-bold tracking-[-0.03em]">{TITLE}</h1>
            <p className="text-body text-ink-600">{DESCRIPTION}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <Button
              disabled={!loaded || full || writes.busy}
              onClick={() => openForm('new')}
              className="h-11 px-[18px] font-bold"
            >
              <Plus aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
              Thêm nhà cung cấp
            </Button>
            {full ? (
              <span className="text-small text-ink-600">{FULL_LIST}</span>
            ) : null}
          </div>
        </header>
        {alerts}
        {query.isPending ? <Loading /> : null}
        {loaded ? (
          <>
            <section className="flex flex-col gap-4 rounded-xl bg-card p-7">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-h3 font-bold tracking-[-0.02em]">
                  Thứ tự dự phòng khi nhập nhanh
                </h2>
                <span className="text-small text-ink-500">
                  Kéo để đổi thứ tự
                </span>
              </div>
              {chain}
              <ChainNote />
            </section>
            {monthFigures}
            <section className="flex flex-col gap-1.5 rounded-xl bg-card p-7">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-h3 font-bold tracking-[-0.02em]">
                  Nhà cung cấp đã thêm
                </h2>
                <span className="inline-flex h-7 items-center rounded-full bg-ink-100 px-3 text-small font-bold">
                  {new Set(providers.map(({ protocol }) => protocol)).size} / 3
                  chuẩn API
                </span>
              </div>
              <ProviderList
                providers={providers}
                busy={writes.busy}
                testing={testing}
                onTest={(provider) => void test(provider)}
                onEdit={({ id }) => openForm(id)}
                onToggle={(provider) => void toggle(provider)}
              />
              {failureNotice}
            </section>
            {form}
          </>
        ) : null}
      </div>
    </div>
  );
}
