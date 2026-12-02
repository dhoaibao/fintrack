import type {
  Category,
  SaveQuickAddInput,
  Transaction,
  Wallet,
} from '@fintrack/shared';
import {
  AmountText,
  BottomSheet,
  Button,
  Checkbox,
  Dialog,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogTitle,
  RedesignScope,
  cn,
} from '@fintrack/ui';
import { formatVnd } from '@fintrack/shared';
import { useNavigate } from '@tanstack/react-router';
import { Check, ChevronLeft, RotateCcw, Sparkle } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AI_PROVIDERS_PATH } from '../ai-providers/path.js';
import { useAiProvidersQuery } from '../ai-providers/queries.js';
import { ApiRequestError, fetchPendingItems } from '../lib/api.js';
import { getTodayIsoDate } from '../lib/date.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { useSaveQuickAddMutation } from '../lib/workspace.js';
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
import { chainLine } from './fallback-copy.js';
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
      className="flex shrink-0 items-center justify-between gap-3 rounded-notice border border-danger/30 bg-danger-soft px-4 py-3 text-small font-semibold text-danger"
    >
      <span className="min-w-0 [overflow-wrap:anywhere]">{message}</span>
      {onRetry ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          className="shrink-0 max-md:h-11"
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
  const phone = useMediaQuery(PHONE_QUERY);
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
  const chain = chainLine(providers);

  const drafts = result?.drafts ?? [];
  const results = result !== null && !parsing;
  const phoneResults = phone && results && showingResults;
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
    <ul
      className={cn(
        'grid shrink-0 grid-cols-1 items-stretch gap-3',
        !phone && drafts.length > 1 && 'grid-cols-2',
      )}
    >
      {(phone ? confirmationFirst(drafts) : drafts).map((draft) => (
        <ItemCard
          key={`${result?.id}:${draft.index}`}
          draft={draft}
          today={today}
          categories={categories}
          wallets={wallets}
          hint={
            drafts.length > 1 && isLastQuestion(draft, drafts)
              ? // ADR-031.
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
    <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2.5 text-small font-semibold text-text md:min-h-0">
      <Checkbox
        checked={learn}
        onChange={(event) => setLearn(event.target.checked)}
      />
      Ghi nhớ cách tôi sửa để lần sau đoán đúng hơn
    </label>
  );

  const savingAll = saveMutation.isPending && !partialPressed;
  const total =
    phone && !showPartial && expense > 0n ? ` · −${formatVnd(expense)} ₫` : '';
  const saveButton = (
    <Button
      size={phone ? 'lg' : 'md'}
      onClick={() => void handleSave()}
      disabled={!canSave}
      loading={savingAll}
      className={cn(phone && 'min-w-0 whitespace-normal')}
    >
      {phone && showPartial
        ? `Lưu cả ${drafts.length}`
        : `Lưu ${drafts.length} giao dịch${total}`}
      {savingAll ? null : (
        <Check aria-hidden="true" className="size-4" strokeWidth={2.2} />
      )}
    </Button>
  );

  const partialCount = partialUnsettled
    ? (unsettled?.input.items.length ?? ready)
    : ready;
  const partialButton = showPartial ? (
    <Button
      variant="secondary"
      size={phone ? 'lg' : 'md'}
      onClick={() => void handleSave(true)}
      disabled={!canSavePartial}
      loading={saveMutation.isPending && partialPressed}
    >
      {phone
        ? `Lưu ${partialCount} khoản`
        : `Lưu ${partialCount} khoản đã chắc`}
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
      className="shrink-0 rounded-notice bg-warning-soft px-4 py-3 text-small font-semibold text-warning"
    >
      Câu đã sửa. Kết quả bên dưới là của câu trước.
    </p>
  ) : null;

  const countTitle = `${drafts.length} khoản đã nhận ra`;
  const found = results ? (
    <fieldset disabled={locked} className="contents">
      {fallbackNotice}
      {items}
      {learnBox}
    </fieldset>
  ) : null;

  const entry = (
    <>
      <SentenceInput
        ref={inputRef}
        value={text}
        onChange={changeText}
        onParse={() => void handleParse()}
        canParse={canParse && !parsing}
      />
      {parsing ? <ParsingSkeleton provider={firstAsked} /> : null}
      {failures}
    </>
  );

  /** Under the field, until a result stands there. */
  const before = (
    <>
      {!parsing ? <Samples onPick={pickSample} /> : null}
      {!parsing && result === null && noProvider ? (
        <NoProviderNotice onAdd={addProvider} />
      ) : null}
    </>
  );

  const parseButton = (
    <ParseButton
      onClick={() => void handleParse()}
      disabled={!canParse || parsing}
      loading={parsing}
    />
  );

  const icon = (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-primary text-on-primary"
    >
      <Sparkle className="size-5" strokeWidth={2} />
    </span>
  );
  const lineClass =
    'flex min-w-0 items-center gap-1.5 text-caption leading-[17px] font-medium text-text-muted';
  const line = (
    <>
      {chain === null ? null : (
        <span
          aria-hidden="true"
          className="size-1.75 shrink-0 rounded-full bg-text-muted"
        />
      )}
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {chain ?? DESCRIPTION}
      </span>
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
    // The results of a phone have no field; the sheet then takes the focus.
    if (!inputRef.current) return;
    event.preventDefault();
    inputRef.current.focus();
  };

  if (phone) {
    return (
      <RedesignScope>
        <BottomSheet
          open
          onOpenChange={handleOpenChange}
          onOpenAutoFocus={focusInput}
          title={TITLE}
          head={{ icon, line: <span className={lineClass}>{line}</span> }}
          ground="bg"
          footer={
            phoneResults ? (
              <>
                {partialButton}
                {saveButton}
              </>
            ) : (
              parseButton
            )
          }
        >
          <div className="flex flex-col gap-3.5">
            {phoneResults ? (
              <>
                <div className="flex items-center gap-2.5">
                  {/* Not on the board (ADR-017). */}
                  <Button
                    variant="secondary"
                    size="icon-lg"
                    aria-label="Quay lại câu đã nhập"
                    onClick={() => setShowingResults(false)}
                    disabled={locked}
                    className="shrink-0 [&_svg]:size-[17px]"
                  >
                    <ChevronLeft aria-hidden="true" strokeWidth={2.2} />
                  </Button>
                  <h3 className="shrink-0 text-[15px] leading-[21px] font-bold">
                    {countTitle}
                  </h3>
                  <ResultPill
                    provider={result.providerName}
                    elapsedMs={result.elapsedMs}
                    className="ml-auto"
                  />
                </div>
                {/* The field is not on this view, which can open after an edit. */}
                {staleNotice}
                {found}
                {failures}
              </>
            ) : (
              <>
                {entry}
                {before}
              </>
            )}
          </div>
        </BottomSheet>
      </RedesignScope>
    );
  }

  return (
    <RedesignScope>
      <Dialog open onOpenChange={handleOpenChange}>
        <DialogContent
          onOpenAutoFocus={focusInput}
          className="w-[min(760px,calc(100%-2rem))] gap-4 rounded-[20px] bg-bg p-5 *:shrink-0 dark:bg-bg"
        >
          <div className="flex items-center gap-3">
            {icon}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <DialogTitle>{TITLE}</DialogTitle>
              <DialogDescription className={cn('mt-0', lineClass)}>
                {line}
              </DialogDescription>
            </div>
            <DialogCloseButton />
          </div>

          {entry}

          {results ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="text-[15px] leading-[21px] font-bold">
                    {countTitle}
                  </h3>
                  <ResultPill
                    provider={result.providerName}
                    elapsedMs={result.elapsedMs}
                  />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!canParse}
                  onClick={() => void handleParse()}
                  className="shrink-0"
                >
                  <RotateCcw
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={2.2}
                  />
                  Phân tích lại
                </Button>
              </div>
              {staleNotice}
              {found}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border bg-surface px-4 py-3.5">
                <div className="flex min-w-0 flex-col">
                  <span className="text-caption font-medium text-text-muted">
                    Tổng chi
                  </span>
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <AmountText
                      amount={expense}
                      kind={expense > 0n ? 'expense' : 'balance'}
                      size={24}
                      className="text-amount"
                    />
                    {waiting > 0 ? (
                      <span className="text-caption font-semibold text-danger">
                        +{waiting} khoản chờ chọn
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                  <Button
                    variant="secondary"
                    disabled={saveMutation.isPending}
                    onClick={() => handleOpenChange(false)}
                  >
                    Hủy
                  </Button>
                  {partialButton}
                  {saveButton}
                </div>
              </div>
            </>
          ) : (
            <>
              {before}
              {parseButton}
            </>
          )}
        </DialogContent>
      </Dialog>
    </RedesignScope>
  );
}
