import type {
  Category,
  SaveQuickAddInput,
  Transaction,
  Wallet,
} from '@fintrack/shared';
import {
  AmountText,
  Button,
  Dialog,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  cn,
} from '@fintrack/ui';
import { useNavigate } from '@tanstack/react-router';
import { Check, ChevronLeft, Sparkle } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AI_PROVIDERS_PATH } from '../ai-providers/path.js';
import { useAiProvidersQuery } from '../ai-providers/queries.js';
import { ApiRequestError, fetchPendingItems } from '../lib/api.js';
import { getTodayIsoDate } from '../lib/date.js';
import { useSaveQuickAddMutation } from '../lib/workspace.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import {
  confirmationFirst,
  isLastQuestion,
  isReady,
  splitDrafts,
  summarize,
  toPendingItem,
  toSaveItem,
  type DraftItem,
} from './draft.js';
import {
  describeQuickAddError,
  saveMayHaveHappened,
  UNKNOWN_SAVE,
} from './errors.js';
import { ItemCard } from './item-card.js';
import {
  NoProviderNotice,
  FallbackNotice,
  ParseButton,
  ParsingSkeleton,
  ResultPill,
  Samples,
  SentenceInput,
} from './panel-parts.js';
import type { QuickAddHandover } from './use-quick-add-host.js';
import { useParse, type ParsedSentence } from './use-parse.js';

/**
 * A save that may or may not have happened. Saving the same parse again settles
 * it and cannot create anything twice, so S02 holds on to it until then.
 */
export interface UnknownSave {
  result: ParsedSentence;
  /** What was sent, and what is sent again. */
  input: SaveQuickAddInput;
  /** What the field held. */
  text: string;
  message: string;
}

export interface QuickAddProps {
  initialText: string;
  /** The unsettled save of an earlier opening, which this one goes on with. */
  unknownSave: UnknownSave | null;
  /** How the command palette left it; an unsettled save comes before it. */
  handover: QuickAddHandover | null;
  onUnknownSave: (save: UnknownSave | null) => void;
  onTextChange: (text: string) => void;
  onClose: () => void;
  /** `waiting` is how many items were left to confirm later, when any. */
  onSaved: (
    parseId: string,
    transactions: Transaction[],
    waiting?: number,
  ) => void;
  /** The parse had been saved before, as when the answer to a save got lost. */
  onAlreadySaved: (parseId: string, count: number, waiting?: number) => void;
  workspaceId: string | null;
  timezone: string;
  wallets: readonly Wallet[];
  categories: readonly Category[];
  /** The wallets and categories are still loading. */
  preparing: boolean;
  prepareError: string | null;
  onRetryPrepare: () => void;
}

const TITLE = 'Nhập nhanh bằng AI';
const DESCRIPTION =
  'Gõ như nhắn tin. Nhiều khoản cách nhau bằng dấu phẩy hoặc xuống dòng.';

function ErrorNotice({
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
      <span>{message}</span>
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

/** How many items of a parse wait to be confirmed; 0 when that is not known. */
async function countWaiting(
  workspaceId: string | null,
  parseId: string,
): Promise<number> {
  if (!workspaceId) return 0;
  try {
    const items = await fetchPendingItems(workspaceId);
    return items.filter((item) => item.parseId === parseId).length;
  } catch {
    return 0;
  }
}

/** Screen S02. It starts over each time it is mounted. */
export function QuickAdd({
  initialText,
  unknownSave,
  handover,
  onUnknownSave,
  onTextChange,
  onClose,
  onSaved,
  onAlreadySaved,
  workspaceId,
  timezone,
  wallets,
  categories,
  preparing,
  prepareError,
  onRetryPrepare,
}: QuickAddProps) {
  const isMobile = useIsMobileViewport();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const handed =
    !unknownSave && handover && 'result' in handover ? handover : null;
  const [text, setText] = useState(unknownSave?.text ?? initialText);
  const [learn, setLearn] = useState(unknownSave?.input.learn ?? true);
  // On mobile, the text and the results are two views.
  const [showingResults, setShowingResults] = useState(
    unknownSave !== null || handed !== null,
  );
  const [saveError, setSaveError] = useState<string | null>(
    unknownSave?.message ?? handed?.error ?? null,
  );
  // While this holds, the items stay as they were sent, and nothing is parsed.
  const [unsettled, setUnsettled] = useState(unknownSave);
  // The same, readable before the screen has been drawn again.
  const unsettledNow = useRef(unknownSave);
  const { result, setResult, parsing, isWaiting, error, parse, cancel } =
    useParse(workspaceId, unknownSave?.result ?? handed?.result ?? null);
  // Until the first parse that was asked for, or an edit of the text.
  const parseWhenReady = useRef(
    !unknownSave && handover !== null && 'parse' in handover,
  );
  const saveMutation = useSaveQuickAddMutation(workspaceId ?? '');
  const saving = useRef(false);
  // Which button was pressed, for the one that shows it is working.
  const [partialPressed, setPartialPressed] = useState(false);
  const navigate = useNavigate();
  const providers = useAiProvidersQuery(workspaceId).data;
  // The notice is only for a list that was read and has no profile.
  const noProvider = providers?.length === 0;
  // The list is in chain order.
  const firstAsked = providers?.find(({ enabled }) => enabled)?.name ?? null;

  const drafts = result?.drafts ?? [];
  const results = result !== null && !parsing;
  const mobileResults = isMobile && results && showingResults;
  const canParse =
    workspaceId !== null &&
    !preparing &&
    prepareError === null &&
    !saveMutation.isPending &&
    unsettled === null &&
    text.trim() !== '';
  const locked = saveMutation.isPending || unsettled !== null;
  const stale = result !== null && result.text !== text.trim();
  const canSave = results && drafts.every(isReady) && !saveMutation.isPending;
  const { expense, waiting } = summarize(drafts);
  const ready = drafts.length - waiting;
  // A save that left items waiting can be sent again as it was, after a lost
  // answer, whatever the items show now.
  const partialUnsettled = (unsettled?.input.pending?.length ?? 0) > 0;
  const showPartial =
    results && (partialUnsettled || (ready > 0 && waiting > 0));
  const canSavePartial = showPartial && !saveMutation.isPending;
  const today = getTodayIsoDate(timezone);

  function changeText(next: string) {
    // What the user is typing now is theirs to send.
    parseWhenReady.current = false;
    setText(next);
    onTextChange(next);
  }

  async function handleParse() {
    // The refs cover a press that comes before the screen shows a save or a
    // parse. One parse at a time: each one can call the providers.
    if (!canParse || saving.current || unsettledNow.current || isWaiting()) {
      return;
    }
    parseWhenReady.current = false;
    setSaveError(null);
    if (await parse(text)) setShowingResults(true);
  }

  const parseIfAsked = useEffectEvent(() => {
    if (parseWhenReady.current) void handleParse();
  });

  useEffect(() => {
    if (!canParse) return;
    // Deferred, so that an effect that React runs twice parses once.
    const timer = setTimeout(() => parseIfAsked());
    return () => clearTimeout(timer);
  }, [canParse]);

  async function handleSave(partial = false) {
    if (!result || saving.current || !(partial ? canSavePartial : canSave)) {
      return;
    }
    saving.current = true;
    setPartialPressed(partial);
    // A parse that is on its way must not replace what is being saved.
    cancel();
    setSaveError(null);
    const before = unsettledNow.current;
    // Captured here, so that a retry sends the same parse and the same items.
    const { ready: readyItems, unready } = splitDrafts(result.drafts);
    const sent = before ?? {
      result,
      input: partial
        ? {
            learn,
            items: readyItems.map(toSaveItem),
            pending: unready.map(toPendingItem),
          }
        : { learn, items: result.drafts.map(toSaveItem) },
    };
    try {
      const transactions = await saveMutation.mutateAsync({
        parseId: sent.result.id,
        input: sent.input,
      });
      const kept = sent.input.pending?.length ?? 0;
      if (kept > 0) onSaved(sent.result.id, transactions, kept);
      else onSaved(sent.result.id, transactions);
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.code === 'CONFLICT') {
        // The save that got lost may have left items waiting: ask the API.
        const waiting = await countWaiting(workspaceId, sent.result.id);
        if (waiting > 0) {
          onAlreadySaved(sent.result.id, sent.input.items.length, waiting);
        } else {
          onAlreadySaved(sent.result.id, sent.input.items.length);
        }
        return;
      }
      const unknown = saveMayHaveHappened(cause, before !== null);
      const message = unknown
        ? `${describeQuickAddError(cause)} ${UNKNOWN_SAVE}`
        : describeQuickAddError(cause);
      const next = unknown ? { ...sent, text, message } : null;
      unsettledNow.current = next;
      setUnsettled(next);
      // The screen shows what a retry will send.
      setResult(sent.result);
      setSaveError(message);
      onUnknownSave(next);
    } finally {
      saving.current = false;
    }
  }

  function updateDrafts(change: (drafts: DraftItem[]) => DraftItem[]) {
    setResult((current) =>
      current ? { ...current, drafts: change(current.drafts) } : current,
    );
  }

  // Closing while a save is on its way would hide how it ended.
  function handleOpenChange(open: boolean) {
    if (!open && !saving.current) onClose();
  }

  const items = (
    <ul className="flex flex-col gap-3.5 lg:gap-4">
      {(isMobile ? confirmationFirst(drafts) : drafts).map((draft) => (
        <ItemCard
          key={`${result?.id}:${draft.index}`}
          draft={draft}
          today={today}
          categories={categories}
          wallets={wallets}
          compact={isMobile}
          hint={
            drafts.length > 1 && isLastQuestion(draft, drafts)
              ? // S-QuickAdd-Desktop.dc.html:53 (ADR-031).
                `Chọn một đáp án là lưu được cả ${drafts.length}. Hoặc lưu ${ready} khoản chắc trước, khoản này chờ ở mục Cần xác nhận.`
              : null
          }
          onChange={(next) => {
            setSaveError(null);
            updateDrafts((current) =>
              current.map((item) => (item.index === next.index ? next : item)),
            );
          }}
          onRemove={
            drafts.length > 1
              ? () => {
                  setSaveError(null);
                  updateDrafts((current) =>
                    current.filter((item) => item.index !== draft.index),
                  );
                }
              : undefined
          }
        />
      ))}
    </ul>
  );

  const learnBox = (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 px-1 text-body-sm font-semibold text-ink-900 lg:min-h-0 lg:py-0.5">
      <span className="relative flex size-[22px] shrink-0">
        <input
          type="checkbox"
          checked={learn}
          onChange={(event) => setLearn(event.target.checked)}
          className="peer size-full cursor-pointer appearance-none rounded-xs border-2 border-ink-300 bg-card outline-hidden checked:border-brand-600 checked:bg-brand-600 focus-visible:shadow-button-ring"
        />
        <Check
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-auto hidden size-3.5 text-card peer-checked:block"
          strokeWidth={3}
        />
      </span>
      Ghi nhớ cách tôi sửa để lần sau đoán đúng hơn
    </label>
  );

  const saveButton = (
    <Button
      size={isMobile ? 'lg' : 'md'}
      onClick={() => void handleSave()}
      disabled={!canSave}
      loading={saveMutation.isPending && !partialPressed}
      className={cn('font-bold', isMobile && 'w-full')}
    >
      {saveMutation.isPending && !partialPressed ? null : (
        <Check aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
      )}
      {isMobile && showPartial
        ? `Lưu cả ${drafts.length}`
        : `Lưu ${drafts.length} giao dịch`}
    </Button>
  );

  // The tone is --secondary, not the lighter one that the canvas draws (ADR-031).
  const partialButton = showPartial ? (
    <Button
      variant="secondary"
      size={isMobile ? 'lg' : 'md'}
      onClick={() => void handleSave(true)}
      disabled={!canSavePartial}
      loading={saveMutation.isPending && partialPressed}
      className={cn('font-bold', isMobile && 'shrink-0')}
    >
      {isMobile
        ? `Lưu ${partialUnsettled ? (unsettled?.input.items.length ?? ready) : ready} khoản`
        : `Lưu ${partialUnsettled ? (unsettled?.input.items.length ?? ready) : ready} khoản đã chắc`}
    </Button>
  ) : null;

  const failures = (
    <>
      {prepareError ? (
        <ErrorNotice message={prepareError} onRetry={onRetryPrepare} />
      ) : null}
      {error ? (
        <ErrorNotice message={error} onRetry={() => void handleParse()} />
      ) : null}
      {saveError ? <ErrorNotice message={saveError} /> : null}
    </>
  );

  const fallbackNotice = result?.fallback ? (
    <FallbackNotice
      attempts={result.fallback}
      canRetry={canParse}
      onRetry={() => void handleParse()}
      onKeep={() =>
        setResult((current) => current && { ...current, fallback: null })
      }
    />
  ) : null;

  const staleNotice = stale ? (
    <p
      role="status"
      className="rounded-lg bg-warning-bg px-4 py-3 text-small font-semibold text-warning-fg"
    >
      Câu đã sửa. Kết quả bên dưới là của câu trước.
    </p>
  ) : null;

  const Title = isMobile ? SheetTitle : DialogTitle;
  const Description = isMobile ? SheetDescription : DialogDescription;

  const body = mobileResults ? (
    // S-QuickAdd-Mobile.dc.html:46-67.
    <>
      <div className="flex items-center gap-2.5">
        {/* Not on the canvas (ADR-017). */}
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label="Quay lại câu đã nhập"
          onClick={() => setShowingResults(false)}
          disabled={locked}
          className="size-11 shrink-0"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={2.4} />
        </Button>
        {/* The title keeps its width; the name in the pill gives way. */}
        <Title className="shrink-0 text-h3 font-bold tracking-[-0.02em]">
          {drafts.length} giao dịch
        </Title>
        <ResultPill
          provider={result.providerName}
          elapsedMs={result.elapsedMs}
          className="ml-auto"
        />
      </div>
      <Description className="sr-only">
        Kiểm tra và xác nhận từng khoản
      </Description>
      {/* The field is not on this view, which can open after an edit. */}
      {staleNotice}
      <fieldset disabled={locked} className="contents">
        {fallbackNotice}
        {items}
        {learnBox}
      </fieldset>
      {failures}
      <div className="sticky bottom-0 -mx-4 mt-auto flex gap-2.5 bg-linear-to-b from-transparent to-background to-35% px-4 pt-10 pb-6">
        {partialButton}
        <div className={cn(partialButton ? 'min-w-0 flex-1' : 'w-full')}>
          {saveButton}
        </div>
      </div>
    </>
  ) : (
    <>
      <div className="flex items-center gap-2.5 lg:gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-primary-foreground lg:size-11">
          <Sparkle aria-hidden="true" className="size-5" strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <Title className="text-h3 font-bold tracking-[-0.02em] lg:text-[20px]">
            {TITLE}
          </Title>
          <Description
            className={cn(
              'text-small font-medium text-ink-600',
              isMobile && 'sr-only',
            )}
          >
            {DESCRIPTION}
          </Description>
        </div>
        <DialogCloseButton className="lg:size-10" />
      </div>

      <SentenceInput
        ref={inputRef}
        value={text}
        onChange={changeText}
        onParse={() => void handleParse()}
        canParse={canParse && !parsing}
      />

      {parsing ? <ParsingSkeleton provider={firstAsked} /> : null}
      {failures}

      {!isMobile && results ? (
        <>
          <div className="flex items-center justify-between gap-3 px-1 pt-1">
            <h3 className="shrink-0 text-[16px] font-bold">
              Tách được {drafts.length} giao dịch
            </h3>
            <ResultPill
              provider={result.providerName}
              elapsedMs={result.elapsedMs}
            />
          </div>
          {staleNotice}
          <fieldset disabled={locked} className="contents">
            {fallbackNotice}
            {items}
            {learnBox}
          </fieldset>
          <div className="flex items-center justify-between gap-3 rounded-lg bg-card px-5 py-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-body-sm font-semibold text-ink-500">
                Tổng chi sẽ ghi
              </span>
              <span className="flex items-baseline gap-2">
                <AmountText amount={expense} kind="balance" size={24} />
                {waiting > 0 ? (
                  <span className="text-small font-semibold text-danger-fg">
                    +{waiting} khoản chờ chọn
                  </span>
                ) : null}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2.5">
              {partialButton}
              {saveButton}
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Before the first result: S-QuickAdd-Mobile.dc.html:33-35. */}
          {!parsing ? <Samples onPick={pickSample} /> : null}
          {!parsing && result === null && noProvider ? (
            <NoProviderNotice onAdd={addProvider} />
          ) : null}
          <div className="mt-auto pt-1">
            <ParseButton
              onClick={() => void handleParse()}
              disabled={!canParse || parsing}
              loading={parsing}
            />
          </div>
        </>
      )}
    </>
  );

  // The host keeps the sentence for the next opening.
  function addProvider() {
    onClose();
    void navigate({ to: AI_PROVIDERS_PATH, search: { provider: 'new' } });
  }

  function pickSample(sample: string) {
    changeText(sample);
    inputRef.current?.focus();
  }

  const focusInput = (event: Event) => {
    event.preventDefault();
    inputRef.current?.focus();
  };

  return isMobile ? (
    <Sheet open onOpenChange={handleOpenChange}>
      <SheetContent
        onOpenAutoFocus={focusInput}
        className={cn(
          'w-[min(460px,100%)] gap-3.5 bg-background px-4 *:shrink-0',
          mobileResults
            ? 'h-[calc(100dvh-64px)] pb-0'
            : 'min-h-[calc(100dvh-150px)]',
        )}
      >
        {body}
      </SheetContent>
    </Sheet>
  ) : (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        onOpenAutoFocus={focusInput}
        // S-QuickAdd-Desktop.dc.html:26.
        className="w-[min(720px,calc(100%-2rem))] items-stretch gap-4 bg-background p-6 text-left *:shrink-0"
      >
        {body}
      </DialogContent>
    </Dialog>
  );
}
