/** Screen S07, as its boards draw it (ADR-020, ADR-054). */
import { MAX_AI_PROVIDERS, type AiProvider } from '@fintrack/shared';
import { Button, Card, Skeleton, useCopy, useLanguage } from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { Plus, Sparkle } from 'lucide-react';
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  reorderAiProviders,
  testAiProvider,
  updateAiProvider,
} from '../lib/api.js';
import { languageInEffect } from '../lib/language-in-effect.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { useActiveWorkspace } from '../lib/workspace.js';
import { SETTINGS_PATH } from '../settings/path.js';
import { Chain, ChainNote } from './chain.js';
import { describeNextInLine, NOTES, PAGE } from './copy.js';
import { describeOrderError, describeRowError } from './errors.js';
import { FigureCards, FiguresLoading } from './figures.js';
import { inOrder } from './order.js';
import { AiHeader, type AddProvider } from './page-header.js';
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

function Alert({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const copy = useCopy(PAGE);
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-notice border border-danger/30 bg-danger-soft px-4 py-3 text-small font-semibold text-danger"
    >
      <span className="min-w-0 [overflow-wrap:anywhere]">{message}</span>
      {onRetry ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          className="shrink-0 max-md:h-11"
        >
          {copy.retry}
        </Button>
      ) : null}
    </div>
  );
}

/** The places of the chain and of the list. */
function ListLoading() {
  const copy = useCopy(PAGE);
  return (
    <div
      role="status"
      aria-label={copy.loading}
      className="flex flex-col gap-3"
    >
      <Skeleton className="h-36 w-full rounded-card" />
      <Skeleton className="h-60 w-full rounded-card" />
    </div>
  );
}

function SectionHead({ title, line }: { title: string; line: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <h2 className="text-card-title text-text">{title}</h2>
      <p className="text-small leading-[19px] text-text-muted">{line}</p>
    </div>
  );
}

/** No profile yet: the one thing to do, and from 768px how it goes. */
function Empty({
  phone,
  disabled,
  onAdd,
}: {
  phone: boolean;
  disabled: boolean;
  onAdd: () => void;
}) {
  const copy = useCopy(PAGE);
  return (
    <>
      <Card padding="none" className="px-5 py-2">
        <div className="flex flex-col items-center gap-2.5 px-4 py-8 text-center">
          <span
            aria-hidden="true"
            className="flex size-13 items-center justify-center rounded-card bg-primary-soft text-primary"
          >
            <Sparkle className="size-6" strokeWidth={2} />
          </span>
          <h2 className="text-[16px] leading-[23px] font-semibold text-text">
            {copy.emptyTitle}
          </h2>
          <p className="max-w-90 text-small leading-5 text-text-muted">
            {phone ? copy.emptyPhone : copy.emptyWide}
          </p>
          <Button disabled={disabled} onClick={onAdd} className="max-md:h-11">
            {copy.add}
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
          </Button>
        </div>
      </Card>
      {phone ? null : (
        <ol className="grid grid-cols-3 gap-3">
          {copy.steps.map((step, index) => (
            <li key={step.title} className="flex">
              <Card padding="none" className="flex w-full flex-col gap-1 p-4">
                <span className="text-caption leading-[17px] font-bold text-primary">
                  {copy.step(index)}
                </span>
                <h3 className="text-body font-semibold text-text">
                  {step.title}
                </h3>
                <p className="text-caption leading-[17px] font-medium text-text-muted">
                  {step.text}
                </p>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function useBack() {
  const router = useRouter();
  const navigate = useNavigate();
  return () => {
    if (router.history.canGoBack()) router.history.back();
    else void navigate({ to: SETTINGS_PATH });
  };
}

/** The screen's frame, with the header that every state of it has. */
function Frame({
  phone,
  line,
  add,
  children,
}: {
  phone: boolean;
  line: string;
  add: AddProvider;
  children: ReactNode;
}) {
  const back = useBack();
  const copy = useCopy(PAGE);
  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-4 max-md:pb-8 md:gap-5">
      <AiHeader phone={phone} line={line} add={add} onBack={back} />
      {phone ? (
        <p className="text-small leading-[19px] text-text-muted">{copy.line}</p>
      ) : null}
      {children}
    </section>
  );
}

const NO_ADD: AddProvider = { disabled: true, full: false, onAdd: () => {} };

export function AiProvidersPage() {
  const { userId, workspaceId, isError, refetch } = useActiveWorkspace();
  const phone = useMediaQuery(PHONE_QUERY);
  const copy = useCopy(PAGE);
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
    <Frame phone={phone} line={copy.lineProtocols} add={NO_ADD}>
      {isError ? (
        <Alert message={copy.loadFailed} onRetry={() => void refetch()} />
      ) : (
        <>
          <FiguresLoading phone={phone} />
          <ListLoading />
        </>
      )}
    </Frame>
  );
}

function AiProviders({
  userId,
  workspaceId,
}: {
  userId: string;
  workspaceId: string;
}) {
  const phone = useMediaQuery(PHONE_QUERY);
  const language = useLanguage();
  const copy = PAGE[language];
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
    if (target && !deletedHere.current.has(target))
      setNotice(NOTES[languageInEffect()].gone);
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
  const empty = loaded !== undefined && loaded.length === 0;
  const addOff = !loaded || full || writes.busy;
  const edited = providers.find(({ id }) => id === target) ?? null;
  const chain = (
    <Chain
      providers={providers}
      disabled={writes.busy}
      compact={phone}
      onReorder={(ids) => void reorder(ids)}
    />
  );

  return (
    <Frame
      phone={phone}
      line={empty ? copy.line : copy.lineProtocols}
      add={{ disabled: addOff, full, onAdd: () => openForm('new') }}
    >
      {notice ? <Alert message={notice} /> : null}
      {/* Apart from the list: a slow or a failed read of these holds nothing
          up. */}
      {figures.isError ? (
        <Alert
          message={copy.figuresFailed}
          onRetry={() => void figures.refetch()}
        />
      ) : null}
      {figures.data ? (
        <FigureCards figures={figures.data} phone={phone} />
      ) : null}
      {figures.isPending ? <FiguresLoading phone={phone} /> : null}
      {query.isError ? (
        <Alert message={copy.loadFailed} onRetry={() => void query.refetch()} />
      ) : null}
      {query.isPending ? <ListLoading /> : null}
      {empty ? (
        <Empty phone={phone} disabled={addOff} onAdd={() => openForm('new')} />
      ) : null}
      {loaded && !empty ? (
        <>
          {failing ? (
            <FailureNotice
              provider={failing}
              next={describeNextInLine(providers, failing, language)}
              busy={writes.busy}
              onFix={({ id }) => openForm(id)}
            />
          ) : null}
          {phone ? (
            <>
              <div className="flex items-center justify-between gap-3 pt-1">
                <h2 className="text-h2 text-text">{copy.chain}</h2>
                <span className="text-caption font-medium text-text-muted">
                  {copy.hold}
                </span>
              </div>
              {chain}
              <ChainNote />
              <h2 className="pt-1 text-h2 text-text">
                {copy.listShort(providers.length)}
              </h2>
              <CompactProviderList
                providers={providers}
                busy={writes.busy}
                onEdit={({ id }) => openForm(id)}
              />
              {full ? (
                <p className="text-caption font-medium text-text-muted">
                  {copy.fullList}
                </p>
              ) : null}
            </>
          ) : (
            <>
              <Card className="flex flex-col gap-3.5">
                <SectionHead title={copy.chainWide} line={copy.drag} />
                {chain}
                <ChainNote />
              </Card>
              <Card className="flex flex-col gap-1.5">
                <SectionHead
                  title={copy.list}
                  line={copy.listCount(providers.length)}
                />
                <ProviderList
                  providers={providers}
                  busy={writes.busy}
                  testing={testing}
                  onTest={(provider) => void test(provider)}
                  onEdit={({ id }) => openForm(id)}
                  onToggle={(provider) => void toggle(provider)}
                />
              </Card>
            </>
          )}
        </>
      ) : null}
      {loaded && target !== undefined && (target === 'new' || edited) ? (
        // The key makes each profile's form its own, with nothing typed in it.
        <ProviderForm
          key={target}
          workspaceId={workspaceId}
          stored={edited}
          writes={writes}
          onClose={closeForm}
          onDeleting={(id) => deletedHere.current.add(id)}
        />
      ) : null}
    </Frame>
  );
}
