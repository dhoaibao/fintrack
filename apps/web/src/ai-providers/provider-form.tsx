/** The add and edit form of S07. Closing it unmounts it, and the key with it. */
import type { AiProvider, AiProviderTest } from '@fintrack/shared';
import {
  Button,
  cn,
  Dialog,
  DialogActions,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogIcon,
  DialogTitle,
  Input,
  SegmentedControl,
  Select,
  Switch,
} from '@fintrack/ui';
import { Check, Eye, EyeOff, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  ApiRequestError,
  createAiProvider,
  deleteAiProvider,
  testAiProvider,
  testAiProviderDraft,
  updateAiProvider,
} from '../lib/api.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { useCategoriesQuery, useWalletsQuery } from '../lib/workspace.js';
import {
  describeQuickAddError,
  saveMayHaveHappened,
} from '../quick-add/errors.js';
import { FormOverlay } from '../transactions/transaction-form-sheet.js';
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
import { TestBanner } from './test-banner.js';
import type { ProviderWrites } from './use-provider-writes.js';

const OPENAI_NOTE =
  'OpenAI-compatible dùng cho OpenAI, DeepSeek, OpenRouter, Groq, Ollama và các dịch vụ cùng chuẩn.';
const OPENAI_NOTE_SHORT =
  'OpenAI-compatible: OpenAI, DeepSeek, OpenRouter, Groq, Ollama…';
const SAVE_BEFORE_TEST = 'Lưu trước rồi kiểm tra, hoặc nhập lại API key.';
// The test does not use the name, so a profile can be tested before it has one.
const UNNAMED = 'Chưa đặt tên';

// The labels and hints of the shared fields, so that all of them match.
const LABEL = 'text-small font-semibold text-text-2';
const HINT = 'text-caption font-medium text-text-muted';
/** What a screen reader alone hears of the form. */
const DESCRIPTION = 'Chuẩn API, địa chỉ, key và model của nhà cung cấp';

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
  onClose,
  onDeleting,
}: {
  workspaceId: string;
  /** The profile that is edited, as the list holds it; null for a new one. */
  stored: AiProvider | null;
  writes: ProviderWrites;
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
  const removeButton = useRef<HTMLButtonElement>(null);
  // As the overlay, settled when the form opens.
  const narrow = useMediaQuery(PHONE_QUERY);
  const [phone] = useState(narrow);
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
    <div className="flex flex-col gap-1.5">
      <span aria-hidden="true" className={LABEL}>
        Chuẩn API
      </span>
      <SegmentedControl
        label="Chuẩn API"
        size="md"
        stretch
        options={PROTOCOLS.map((protocol) => ({
          value: protocol.value,
          label: protocol.shortLabel,
        }))}
        value={values.protocol}
        onValueChange={(next) =>
          change({ protocol: next as FormValues['protocol'] })
        }
      />
      {values.protocol === 'openai' ? (
        <span className={HINT}>{phone ? OPENAI_NOTE_SHORT : OPENAI_NOTE}</span>
      ) : null}
    </div>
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
        className="pr-11"
      />
      {/* 25px: the label and its gap; 40px, and 44px to touch on a phone. */}
      <button
        type="button"
        aria-label={showKey ? 'Ẩn API key' : 'Hiện API key'}
        aria-pressed={showKey}
        onClick={() => setShowKey(!showKey)}
        className="absolute top-6.25 right-0 flex size-10 cursor-pointer items-center justify-center rounded-control text-text-muted outline-hidden focus-visible:shadow-halo-button max-md:after:absolute max-md:after:-inset-0.5"
      >
        <Reveal aria-hidden="true" className="size-4" strokeWidth={2} />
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
    />
  );

  // Anthropic is sent no temperature (ADR-019). The value is kept.
  const temperatureField =
    values.protocol === 'anthropic' ? null : (
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="flex justify-between gap-3">
          <label htmlFor={`${ids}-temperature`} className={LABEL}>
            Độ sáng tạo
          </label>
          <span aria-hidden="true" className="text-small text-text-muted">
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
          className="h-10 w-full cursor-pointer rounded-control accent-primary outline-hidden focus-visible:shadow-halo-button max-md:h-11"
        />
      </div>
    );

  const timeoutField = (
    <Select
      label="Chờ tối đa"
      options={timeoutChoices(stored?.timeoutMs ?? values.timeoutMs).map(
        (ms) => ({ value: String(ms), label: `${formatSeconds(ms)} giây` }),
      )}
      value={String(values.timeoutMs)}
      onValueChange={(next) => change({ timeoutMs: Number(next) })}
    />
  );

  const testButton = (
    <Button
      variant="secondary"
      size={phone ? 'lg' : 'md'}
      disabled={testBlocked || saving}
      loading={test.status === 'running'}
      aria-describedby={testBlocked ? `${ids}-test-hint` : undefined}
      onClick={() => void runTest()}
      className={phone ? 'w-full' : undefined}
    >
      Kiểm tra kết nối
      {test.status === 'running' ? null : (
        <ShieldCheck aria-hidden="true" className="size-4" strokeWidth={2.2} />
      )}
    </Button>
  );

  const cancelButton = (
    <Button
      variant="secondary"
      size={phone ? 'lg' : 'md'}
      onClick={onClose}
      className={phone ? 'flex-1' : undefined}
    >
      Hủy
    </Button>
  );

  const saveButton = (
    <Button
      size={phone ? 'lg' : 'md'}
      disabled={writes.busy}
      loading={saving}
      onClick={() => void save()}
      className={phone ? 'flex-1' : undefined}
    >
      {phone || stored ? 'Lưu' : 'Lưu và thêm vào cuối chuỗi'}
      {saving ? null : (
        <Check aria-hidden="true" className="size-4" strokeWidth={2.2} />
      )}
    </Button>
  );

  const confirmDelete = stored ? (
    <Dialog open={confirming} onOpenChange={setConfirming}>
      <DialogContent
        alert
        onCloseAutoFocus={(event) => {
          const target = removeButton.current;
          if (!target?.isConnected || target.disabled) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <DialogIcon>
          <Trash2 />
        </DialogIcon>
        <DialogTitle className="[overflow-wrap:anywhere]">
          Xóa {stored.name}?
        </DialogTitle>
        <DialogDescription>Key đã lưu cũng bị xóa.</DialogDescription>
        <DialogActions className="max-md:*:h-11">
          <DialogCancel asChild>
            <Button variant="secondary">Hủy</Button>
          </DialogCancel>
          <Button variant="danger-solid" onClick={() => void remove()}>
            Xóa nhà cung cấp
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  ) : null;

  return (
    <FormOverlay
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      hint={null}
      description={DESCRIPTION}
    >
      {/* No form element: nothing here may submit or keep the key. */}
      <div className="flex flex-col gap-4">
        {protocolField}
        {nameField}
        {baseUrlField}
        {/* The placeholder of a stored key needs the whole width. */}
        <div
          className={cn(
            'grid items-start gap-3',
            stored ? 'grid-cols-1' : 'grid-cols-2',
          )}
        >
          {keyField}
          {modelField}
        </div>
        <div className="grid grid-cols-2 items-start gap-3">
          {temperatureField}
          {timeoutField}
        </div>
        {stored ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Switch
              checked={values.enabled}
              onChange={(enabled) => change({ enabled }, false)}
            >
              Bật
            </Switch>
            <Button
              ref={removeButton}
              variant="danger"
              disabled={writes.busy}
              onClick={() => setConfirming(true)}
              className="max-md:h-11"
            >
              Xóa nhà cung cấp
              <Trash2 aria-hidden="true" className="size-4" strokeWidth={2.2} />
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
        <div className="flex items-start gap-2 text-caption font-medium text-text-muted">
          <Lock
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0"
            strokeWidth={2}
          />
          <div className="flex min-w-0 flex-col gap-1">
            <p>{KEY_NOTE}</p>
            <p>{FREE_TEXT_NOTE}</p>
          </div>
        </div>
        {formError ? (
          <div
            role="alert"
            className="rounded-notice border border-danger/30 bg-danger-soft px-4 py-3 text-small font-semibold [overflow-wrap:anywhere] text-danger"
          >
            {formError}
          </div>
        ) : null}
        {testBlocked ? (
          <p id={`${ids}-test-hint`} className={HINT}>
            {SAVE_BEFORE_TEST}
          </p>
        ) : null}
        {phone ? (
          <div className="flex flex-col gap-2.5 pt-1">
            {testButton}
            <div className="flex gap-2.5">
              {cancelButton}
              {saveButton}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4 dark:border-border-strong">
            {testButton}
            <span className="flex-1" />
            {cancelButton}
            {saveButton}
          </div>
        )}
      </div>
      {confirmDelete}
    </FormOverlay>
  );
}
