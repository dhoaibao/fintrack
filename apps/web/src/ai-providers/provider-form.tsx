/** The add and edit form of S07. Closing it unmounts it, and the key with it. */
import type { AiProvider, AiProviderTest } from '@fintrack/shared';
import {
  Button,
  Dialog,
  DialogActions,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogIcon,
  DialogTitle,
  Input,
  cn,
} from '@fintrack/ui';
import {
  Check,
  ChevronLeft,
  Eye,
  EyeOff,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  ApiRequestError,
  createAiProvider,
  deleteAiProvider,
  testAiProvider,
  testAiProviderDraft,
  updateAiProvider,
} from '../lib/api.js';
import { useCategoriesQuery, useWalletsQuery } from '../lib/workspace.js';
import {
  describeQuickAddError,
  saveMayHaveHappened,
} from '../quick-add/errors.js';
import {
  BASE_URL_DROPPED,
  FIELD_ERRORS,
  formatSeconds,
  FREE_TEXT_NOTE,
  FULL,
  KEY_AGAIN,
  KEY_NOTE,
  protocolInfo,
  PROTOCOLS,
  UNKNOWN_CREATE,
  type FieldName,
} from './copy.js';
import {
  checkChange,
  checkWithKey,
  hasMoved,
  initialValues,
  testsAsStored,
  timeoutChoices,
  withProtocol,
  type FieldErrors,
  type FormValues,
} from './draft.js';
import { describeRowError, isGone, refusedFields } from './errors.js';
import { Switch } from './switch.js';
import { TestBanner } from './test-banner.js';
import type { ProviderWrites } from './use-provider-writes.js';

const OPENAI_NOTE =
  'OpenAI-compatible dùng cho OpenAI, DeepSeek, OpenRouter, Groq, Ollama và các dịch vụ cùng chuẩn.';
const OPENAI_NOTE_SHORT =
  'OpenAI-compatible: OpenAI, DeepSeek, OpenRouter, Groq, Ollama…';
const SAVE_BEFORE_TEST = 'Lưu trước rồi kiểm tra, hoặc nhập lại API key.';
// The test does not use the name, so a profile can be tested before it has one.
const UNNAMED = 'Chưa đặt tên';

// The size of the labels of the shared field, so that all of them match.
const LABEL = 'text-small font-semibold';
const HINT = 'text-small text-ink-600';

type TestState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'done'; test: AiProviderTest; timeoutMs: number };

/** What went wrong with a save, when no field is to blame. */
function describeSaveFailure(cause: unknown, creating: boolean): string {
  const described = describeQuickAddError(cause);
  const code = cause instanceof ApiRequestError ? cause.code : null;
  // A missing master key comes with status 409 too, so the code decides.
  if (creating && code === 'CONFLICT') return FULL;
  return creating && saveMayHaveHappened(cause, false)
    ? `${described} ${UNKNOWN_CREATE}`
    : described;
}

export function ProviderForm({
  workspaceId,
  stored,
  writes,
  compact,
  onClose,
  onDeleting,
}: {
  workspaceId: string;
  /** The profile that is edited, as the list holds it; null for a new one. */
  stored: AiProvider | null;
  writes: ProviderWrites;
  /** The full page of a phone, in place of a section of the desktop page. */
  compact: boolean;
  onClose: () => void;
  /** So that the screen does not report the profile as gone. */
  onDeleting: (providerId: string) => void;
}) {
  const ids = useId();
  const [values, setValues] = useState(() => initialValues(stored));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [test, setTest] = useState<TestState>({ status: 'idle' });
  // Grows when a tested setting changes, so that a late answer is dropped.
  const version = useRef(0);
  const testingVersion = useRef<number | null>(null);
  const mounted = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const categories = useCategoriesQuery(workspaceId).data ?? [];
  const wallets = useWalletsQuery(workspaceId).data ?? [];

  // The switch in the list saves at once. The form follows the stored value
  // when it changes, so that a later save does not undo it.
  const [seenEnabled, setSeenEnabled] = useState(stored?.enabled);
  if (stored && stored.enabled !== seenEnabled) {
    setSeenEnabled(stored.enabled);
    setValues((current) => ({ ...current, enabled: stored.enabled }));
  }

  useEffect(() => {
    mounted.current = true;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView?.({ block: 'nearest' });
    return () => {
      mounted.current = false;
    };
  }, []);

  const title = stored ? 'Sửa nhà cung cấp' : 'Thêm nhà cung cấp';
  const keyBlank = values.apiKey.trim() === '';
  const savedTest =
    stored !== null && keyBlank && testsAsStored(values, stored);
  const testBlocked = stored !== null && keyBlank && !savedTest;
  const info = protocolInfo(values.protocol);

  function change(next: Partial<FormValues>, tested = true) {
    setValues((current) =>
      next.protocol
        ? withProtocol(current, next.protocol)
        : { ...current, ...next },
    );
    setErrors((current) => {
      const left = { ...current };
      for (const field of Object.keys(next)) delete left[field as FieldName];
      // The suggestion of the protocol replaces the address.
      if (next.protocol) delete left.baseUrl;
      return left;
    });
    setFormError(null);
    if (tested) {
      version.current += 1;
      setTest({ status: 'idle' });
    }
  }

  /** Puts a refusal of the API at its fields, or under the form. */
  function explain(cause: unknown, fallback: string) {
    const known = refusedFields(cause).filter((field): field is FieldName =>
      Object.hasOwn(FIELD_ERRORS, field),
    );
    if (known.length === 0) {
      setFormError(fallback);
      return;
    }
    const next: FieldErrors = {};
    for (const field of known) next[field] = FIELD_ERRORS[field];
    // Unchanged, and refused: the operator took it off the allowed list.
    if (next.baseUrl && stored && values.baseUrl.trim() === stored.baseUrl) {
      next.baseUrl = BASE_URL_DROPPED;
    }
    if (next.apiKey && stored && keyBlank) next.apiKey = KEY_AGAIN;
    setErrors(next);
  }

  async function save() {
    const checked = stored ? checkChange(values, stored) : checkWithKey(values);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setFormError(null);
    setSaving(true);
    const outcome = await writes.write(async () => {
      writes.keep(
        await (stored
          ? updateAiProvider(workspaceId, stored.id, checked.input)
          : createAiProvider(
              workspaceId,
              checked.input as Parameters<typeof createAiProvider>[1],
            )),
      );
    });
    if (!mounted.current) return;
    setSaving(false);
    if (!outcome) return;
    if (outcome.ok) {
      onClose();
      return;
    }
    const { cause } = outcome;
    explain(cause, describeSaveFailure(cause, !stored));
  }

  async function remove() {
    if (!stored) return;
    setConfirming(false);
    setFormError(null);
    onDeleting(stored.id);
    const outcome = await writes.write(() =>
      deleteAiProvider(workspaceId, stored.id),
    );
    // Once the profile is gone from the list, the screen closes the form.
    if (!outcome || !mounted.current) return;
    if (outcome.ok || isGone(outcome.cause)) onClose();
    else setFormError(describeQuickAddError(outcome.cause));
  }

  async function runTest() {
    const started = version.current;
    // The ref also covers a second press before the screen is drawn again.
    if (testBlocked || testingVersion.current === started) return;
    let send: () => Promise<AiProviderTest>;
    if (savedTest) {
      send = () => testAiProvider(workspaceId, stored!.id, stored!.timeoutMs);
    } else {
      const checked = checkWithKey({
        ...values,
        name: values.name.trim() || UNNAMED,
      });
      if (!checked.ok) {
        setErrors(checked.errors);
        return;
      }
      send = () => testAiProviderDraft(workspaceId, checked.input);
    }
    testingVersion.current = started;
    setErrors({});
    setFormError(null);
    setTest({ status: 'running' });
    const current = () => mounted.current && version.current === started;
    try {
      const result = await send();
      if (current()) {
        setTest({
          status: 'done',
          test: result,
          timeoutMs: values.timeoutMs,
        });
      }
    } catch (cause) {
      if (current()) {
        setTest({ status: 'idle' });
        explain(cause, describeRowError(cause, values.name.trim() || UNNAMED));
      }
    }
    if (testingVersion.current === started) testingVersion.current = null;
    // A test of a saved profile is recorded as its last call.
    if (savedTest) await writes.reload();
  }

  const protocolField = (
    <fieldset className="flex flex-col gap-1.5">
      <legend className={cn(LABEL, 'mb-1.5')}>Chuẩn API</legend>
      <div className="flex gap-1 rounded-full bg-ink-100 p-1">
        {PROTOCOLS.map((protocol) => (
          <label
            key={protocol.value}
            className={cn(
              'flex h-11 flex-1 cursor-pointer items-center justify-center rounded-full text-body-sm font-semibold whitespace-nowrap has-focus-visible:shadow-button-ring',
              values.protocol === protocol.value
                ? 'bg-ink-900 text-card'
                : 'text-ink-600',
            )}
          >
            <input
              type="radio"
              name={`${ids}-protocol`}
              value={protocol.value}
              checked={values.protocol === protocol.value}
              onChange={() => change({ protocol: protocol.value })}
              className="sr-only"
            />
            {compact ? protocol.shortLabel : protocol.label}
          </label>
        ))}
      </div>
      {values.protocol === 'openai' ? (
        <span className={HINT}>
          {compact ? OPENAI_NOTE_SHORT : OPENAI_NOTE}
        </span>
      ) : null}
    </fieldset>
  );

  const nameField = (
    <Input
      label="Tên hiển thị"
      value={values.name}
      maxLength={60}
      autoComplete="off"
      error={errors.name}
      onChange={(event) => change({ name: event.target.value }, false)}
    />
  );

  const baseUrlField = (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Input
        label="Base URL"
        type="url"
        inputMode="url"
        value={values.baseUrl}
        maxLength={500}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        error={errors.baseUrl}
        aria-describedby={`${ids}-url-hint`}
        onChange={(event) => change({ baseUrl: event.target.value })}
        className="font-mono text-body-sm"
      />
      <span id={`${ids}-url-hint`} className={HINT}>
        {info.baseUrlHint}
      </span>
    </div>
  );

  const keyPlaceholder = !stored
    ? undefined
    : hasMoved(values, stored)
      ? 'Nhập lại API key'
      : `•••• ${stored.keyLast4} · để trống để giữ key cũ`;
  const Reveal = showKey ? EyeOff : Eye;
  const keyField = (
    <div className="relative min-w-0">
      {/* Nothing may fill this in or offer to keep it: a saved password that
          landed here would be sent to the provider. */}
      <Input
        label="API key"
        type={showKey ? 'text' : 'password'}
        value={values.apiKey}
        maxLength={512}
        placeholder={keyPlaceholder}
        autoComplete="new-password"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        data-1p-ignore=""
        data-lpignore="true"
        data-bwignore=""
        error={errors.apiKey}
        onChange={(event) => change({ apiKey: event.target.value })}
        className="pr-14 font-mono text-body-sm"
      />
      {/* 28px: the label and its gap, then centered in the 48px field. */}
      <button
        type="button"
        aria-label={showKey ? 'Ẩn API key' : 'Hiện API key'}
        aria-pressed={showKey}
        onClick={() => setShowKey(!showKey)}
        className="absolute top-[28px] right-1.5 flex size-11 cursor-pointer items-center justify-center rounded-full text-ink-500 outline-hidden focus-visible:shadow-button-ring"
      >
        <Reveal aria-hidden="true" className="size-4.5" strokeWidth={2} />
      </button>
    </div>
  );

  const modelField = (
    <Input
      label="Model"
      value={values.model}
      maxLength={200}
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      error={errors.model}
      onChange={(event) => change({ model: event.target.value })}
      className="font-mono text-body-sm"
    />
  );

  // Anthropic is sent no temperature (ADR-019). The value is kept.
  const temperatureField =
    values.protocol === 'anthropic' ? null : (
      <div className="flex flex-col gap-2">
        <span className="flex justify-between gap-3">
          <label htmlFor={`${ids}-temperature`} className={LABEL}>
            Độ sáng tạo
          </label>
          <span aria-hidden="true" className="text-body-sm text-ink-600">
            {String(values.temperature).replace('.', ',')}
          </span>
        </span>
        <input
          id={`${ids}-temperature`}
          type="range"
          min={0}
          max={1}
          step={0.1}
          value={values.temperature}
          onChange={(event) =>
            change({ temperature: Number(event.target.value) })
          }
          className="h-12 w-full cursor-pointer accent-brand-600 outline-hidden focus-visible:shadow-button-ring"
        />
      </div>
    );

  const timeoutField = (
    <div className="flex flex-col gap-2">
      <label htmlFor={`${ids}-timeout`} className={LABEL}>
        Chờ tối đa
      </label>
      <select
        id={`${ids}-timeout`}
        value={values.timeoutMs}
        onChange={(event) => change({ timeoutMs: Number(event.target.value) })}
        className="h-12 w-full cursor-pointer rounded-md border-2 border-input bg-card px-3.5 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring"
      >
        {timeoutChoices(stored?.timeoutMs ?? values.timeoutMs).map((ms) => (
          <option key={ms} value={ms}>
            {formatSeconds(ms)} giây
          </option>
        ))}
      </select>
    </div>
  );

  const rest = (
    <>
      {stored ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Switch
            checked={values.enabled}
            onChange={(enabled) => change({ enabled }, false)}
            className="min-h-11"
          >
            Bật
          </Switch>
          <Button
            variant="danger"
            size="sm"
            disabled={writes.busy}
            onClick={() => setConfirming(true)}
            className="max-lg:h-11"
          >
            <Trash2 aria-hidden="true" className="size-4" strokeWidth={2} />
            Xóa nhà cung cấp
          </Button>
        </div>
      ) : null}
      {test.status === 'done' ? (
        <TestBanner
          test={test.test}
          timeoutMs={test.timeoutMs}
          categories={categories}
          wallets={wallets}
        />
      ) : null}
      <div className="flex items-start gap-3 rounded-[20px] bg-ink-50 px-4 py-3.5 max-lg:bg-card">
        <ShieldCheck
          aria-hidden="true"
          className="size-5 shrink-0 text-ink-600"
          strokeWidth={2}
        />
        <div className="flex flex-col gap-2 text-small leading-[19px] text-ink-600">
          <p>{KEY_NOTE}</p>
          <p>{FREE_TEXT_NOTE}</p>
        </div>
      </div>
      {formError ? (
        <div
          role="alert"
          className="rounded-lg bg-danger-bg px-4 py-3 text-small font-semibold break-words text-danger-fg"
        >
          {formError}
        </div>
      ) : null}
      {testBlocked ? (
        <p id={`${ids}-test-hint`} className={HINT}>
          {SAVE_BEFORE_TEST}
        </p>
      ) : null}
    </>
  );

  const testButton = (
    <Button
      variant="secondary"
      size={compact ? 'lg' : 'md'}
      disabled={testBlocked || saving}
      loading={test.status === 'running'}
      aria-describedby={testBlocked ? `${ids}-test-hint` : undefined}
      onClick={() => void runTest()}
      className={cn('shrink-0 font-bold', compact ? 'bg-card' : 'bg-ink-100')}
    >
      {compact ? 'Kiểm tra' : 'Kiểm tra kết nối'}
    </Button>
  );

  const saveButton = (
    <Button
      size={compact ? 'lg' : 'md'}
      disabled={writes.busy}
      loading={saving}
      onClick={() => void save()}
      className={cn('font-bold', compact && 'flex-1')}
    >
      {saving ? null : (
        <Check aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
      )}
      {compact || stored ? 'Lưu' : 'Lưu và thêm vào cuối chuỗi'}
    </Button>
  );

  const confirmDelete = stored ? (
    <Dialog open={confirming} onOpenChange={setConfirming}>
      <DialogContent alert>
        <DialogIcon>
          <Trash2 />
        </DialogIcon>
        <DialogTitle className="break-words">Xóa {stored.name}?</DialogTitle>
        <DialogDescription>Key đã lưu cũng bị xóa.</DialogDescription>
        <DialogActions>
          <Button variant="danger-solid" onClick={() => void remove()}>
            Xóa
          </Button>
          <DialogCancel asChild>
            <Button variant="secondary">Hủy</Button>
          </DialogCancel>
        </DialogActions>
      </DialogContent>
    </Dialog>
  ) : null;

  const headingElement = (
    <h2
      ref={heading}
      id={`${ids}-title`}
      tabIndex={-1}
      className={cn(
        'flex-1 font-bold outline-hidden',
        compact ? 'text-[17px]' : 'text-h3 tracking-[-0.02em]',
      )}
    >
      {title}
    </h2>
  );

  if (compact) {
    return (
      // S-AI-Mobile.dc.html:27-36.
      <section
        aria-labelledby={`${ids}-title`}
        className="flex min-h-[calc(100dvh-2.5rem)] flex-col gap-3.5"
      >
        <header className="flex items-center gap-2.5 pt-2 pb-1">
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label="Quay lại"
            onClick={onClose}
            className="size-11 bg-card"
          >
            <ChevronLeft aria-hidden="true" strokeWidth={2.4} />
          </Button>
          {headingElement}
        </header>
        {protocolField}
        {nameField}
        {baseUrlField}
        {keyField}
        {modelField}
        {temperatureField}
        {timeoutField}
        {rest}
        <div className="sticky bottom-0 -mx-4 mt-auto flex gap-2 bg-linear-to-b from-transparent to-background to-35% px-4 pt-10 pb-6">
          {testButton}
          {saveButton}
        </div>
        {confirmDelete}
      </section>
    );
  }

  return (
    // S-AI-Desktop.dc.html:60-63.
    <section
      aria-labelledby={`${ids}-title`}
      className="flex flex-col gap-4 rounded-xl bg-card p-7"
    >
      <div className="flex items-center gap-3">
        {headingElement}
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label="Đóng"
          onClick={onClose}
          className="bg-ink-100 [&_svg]:size-4"
        >
          <X aria-hidden="true" strokeWidth={2.4} />
        </Button>
      </div>
      {protocolField}
      <div className="grid grid-cols-2 items-start gap-3.5">
        {nameField}
        {baseUrlField}
        {keyField}
        {modelField}
        {temperatureField}
        {timeoutField}
      </div>
      {rest}
      <div className="flex items-center justify-between gap-3 pt-1">
        {testButton}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose} className="font-bold">
            Hủy
          </Button>
          {saveButton}
        </div>
      </div>
      {confirmDelete}
    </section>
  );
}
