import type { AiProvider } from '@fintrack/shared';
import { Button, cn } from '@fintrack/ui';
import { CircleAlert, Pencil } from 'lucide-react';
import {
  describeFailure,
  describeStatus,
  failureTitle,
  needsNewKey,
  protocolInfo,
} from './copy.js';
import { StatusPill } from './status-pill.js';
import { Switch } from './switch.js';

const EMPTY = 'Chưa có nhà cung cấp nào.';

function Tile({
  provider,
  className,
}: {
  provider: AiProvider;
  className: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-[14px] font-bold uppercase',
        protocolInfo(provider.protocol).tint,
        className,
      )}
    >
      {/* By code point, so that a character beyond the first plane is whole. */}
      {Array.from(provider.name)[0]}
    </span>
  );
}

export interface ProviderActions {
  /** While a write is on its way, nothing else may change the profiles. */
  busy: boolean;
  /** The profiles whose saved test is on its way. */
  testing: ReadonlySet<string>;
  onTest: (provider: AiProvider) => void;
  onEdit: (provider: AiProvider) => void;
  onToggle: (provider: AiProvider) => void;
}

/** S-AI-Desktop.dc.html:36-60. */
export function ProviderList({
  providers,
  busy,
  testing,
  onTest,
  onEdit,
  onToggle,
}: ProviderActions & { providers: readonly AiProvider[] }) {
  if (providers.length === 0) {
    return <p className="py-4 text-body-sm text-ink-600">{EMPTY}</p>;
  }
  return (
    <ul aria-label="Nhà cung cấp đã thêm">
      {providers.map((provider) => (
        <li
          key={provider.id}
          aria-label={provider.name}
          className="flex items-center gap-4 border-b-2 border-ink-100 py-[18px] last:border-b-0"
        >
          <Tile provider={provider} className="size-11 text-h3" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span className="truncate text-[16px] font-semibold">
                {provider.name}
              </span>
              <span
                className={cn(
                  'inline-flex h-6 shrink-0 items-center rounded-full px-3 text-caption font-bold',
                  protocolInfo(provider.protocol).tint,
                )}
              >
                {protocolInfo(provider.protocol).badge}
              </span>
            </div>
            <div className="flex gap-4 font-mono text-caption font-medium whitespace-nowrap text-ink-500">
              {/* The address gives way first. */}
              <span className="max-w-[50%] shrink-0 truncate">
                {provider.model}
              </span>
              <span className="shrink-0">•••• {provider.keyLast4}</span>
              <span className="truncate">{provider.baseUrl}</span>
            </div>
          </div>
          <StatusPill
            {...describeStatus(provider.lastCall)}
            className="shrink-0 self-start"
          />
          <Button
            variant="secondary"
            size="sm"
            loading={testing.has(provider.id)}
            onClick={() => onTest(provider)}
            aria-label={`Kiểm tra ${provider.name}`}
            className="shrink-0 bg-ink-100 font-bold"
          >
            Kiểm tra
          </Button>
          <Button
            variant="secondary"
            size="icon-sm"
            disabled={busy}
            onClick={() => onEdit(provider)}
            aria-label={`Sửa ${provider.name}`}
            className="shrink-0 bg-ink-100 [&_svg]:size-4"
          >
            <Pencil aria-hidden="true" strokeWidth={2} />
          </Button>
          <Switch
            checked={provider.enabled}
            disabled={busy}
            label={`Bật ${provider.name}`}
            onChange={() => onToggle(provider)}
          />
        </li>
      ))}
    </ul>
  );
}

/** S-AI-Mobile.dc.html:23. A row opens the profile. */
export function CompactProviderList({
  providers,
  busy,
  onEdit,
}: Pick<ProviderActions, 'busy' | 'onEdit'> & {
  providers: readonly AiProvider[];
}) {
  if (providers.length === 0) {
    return (
      <section className="rounded-xl bg-card px-4 py-1">
        <p className="py-4 text-body-sm text-ink-600">{EMPTY}</p>
      </section>
    );
  }
  return (
    <section className="rounded-xl bg-card px-4 py-0.5">
      <ul aria-label="Nhà cung cấp đã thêm">
        {providers.map((provider) => (
          <li
            key={provider.id}
            className="border-b-2 border-ink-100 last:border-b-0"
          >
            <button
              type="button"
              disabled={busy}
              onClick={() => onEdit(provider)}
              className="flex w-full cursor-pointer items-center gap-3 py-3.5 text-left outline-hidden focus-visible:shadow-button-ring"
            >
              <Tile provider={provider} className="size-10 text-[16px]" />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-legacy-body font-semibold">
                  {provider.name}
                </span>
                <span className="truncate font-mono text-caption font-medium text-ink-500">
                  {provider.model}
                </span>
              </span>
              <StatusPill
                tone={describeStatus(provider.lastCall).tone}
                label={describeStatus(provider.lastCall).compactLabel}
                className="max-w-1/2 shrink-0 self-start"
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The enabled profile highest in the chain whose last call failed. */
export function firstFailing(
  providers: readonly AiProvider[],
): AiProvider | undefined {
  return providers.find(
    ({ enabled, lastCall }) =>
      enabled && lastCall !== null && lastCall.outcome !== 'success',
  );
}

/** S-AI-Desktop.dc.html:60 and S-AI-Mobile.dc.html:24. */
export function FailureNotice({
  provider,
  next,
  busy,
  compact,
  onFix,
}: {
  provider: AiProvider;
  /** Where parses go when this profile fails. */
  next: string;
  busy: boolean;
  compact: boolean;
  onFix: (provider: AiProvider) => void;
}) {
  return (
    <section
      aria-label="Nhà cung cấp đang lỗi"
      className={cn(
        'flex gap-3 rounded-[20px] bg-danger-bg',
        compact ? 'items-center px-3.5 py-3' : 'items-start px-4 py-3.5',
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-card text-danger-fg">
        <CircleAlert aria-hidden="true" className="size-4" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body-sm font-semibold break-words">
          {failureTitle(provider)}
        </span>
        <span className="text-small text-ink-700">
          {describeFailure(provider.lastCall!, provider.timeoutMs)} {next}
        </span>
      </div>
      <Button
        variant="danger-solid"
        size="sm"
        disabled={busy}
        onClick={() => onFix(provider)}
        className="shrink-0 font-bold max-lg:h-11"
      >
        {needsNewKey(provider.lastCall!) ? 'Cập nhật key' : 'Sửa'}
      </Button>
    </section>
  );
}
