import type { AiProvider } from '@fintrack/shared';
import { Button, Card, cn, Switch, useLanguage } from '@fintrack/ui';
import { CircleAlert, Pencil, ShieldCheck } from 'lucide-react';
import {
  describeFailure,
  describeStatus,
  failureTitle,
  LIST,
  needsNewKey,
  PAGE,
  protocolInfo,
  providerLine,
} from './copy.js';
import { StatusPill } from './status-pill.js';

function Tile({ provider }: { provider: AiProvider }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-icon text-[16px] leading-[23px] font-bold uppercase',
        protocolInfo(provider.protocol).tint,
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

/** The profiles as rows with their controls, from 768px. */
export function ProviderList({
  providers,
  busy,
  testing,
  onTest,
  onEdit,
  onToggle,
}: ProviderActions & { providers: readonly AiProvider[] }) {
  const language = useLanguage();
  const copy = LIST[language];
  return (
    <ul aria-label={PAGE[language].list}>
      {providers.map((provider) => (
        <li
          key={provider.id}
          aria-label={provider.name}
          className="flex min-h-18 flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-border py-3 first:border-t-0"
        >
          <Tile provider={provider} />
          <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 text-[15px] leading-[21px] font-semibold [overflow-wrap:anywhere]">
                {provider.name}
              </span>
              <StatusPill {...describeStatus(provider.lastCall, language)} />
            </div>
            <p className="text-caption font-medium [overflow-wrap:anywhere] text-text-muted">
              {providerLine(provider)}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-3.5">
            <Switch
              checked={provider.enabled}
              disabled={busy}
              label={copy.enable(provider.name)}
              onChange={() => onToggle(provider)}
            />
            <Button
              variant="secondary"
              size="sm"
              loading={testing.has(provider.id)}
              onClick={() => onTest(provider)}
              aria-label={copy.testNamed(provider.name)}
            >
              {copy.test}
              {testing.has(provider.id) ? null : (
                <ShieldCheck
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={2.2}
                />
              )}
            </Button>
            <Button
              variant="secondary"
              size="icon-sm"
              disabled={busy}
              onClick={() => onEdit(provider)}
              aria-label={copy.editNamed(provider.name)}
              className="size-8.5"
            >
              <Pencil aria-hidden="true" strokeWidth={2} />
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** The profiles of a phone: a row opens its profile. */
export function CompactProviderList({
  providers,
  busy,
  onEdit,
}: Pick<ProviderActions, 'busy' | 'onEdit'> & {
  providers: readonly AiProvider[];
}) {
  const language = useLanguage();
  return (
    <Card padding="none" className="px-4 py-0.5">
      <ul aria-label={PAGE[language].list}>
        {providers.map((provider) => {
          const status = describeStatus(provider.lastCall, language);
          return (
            <li
              key={provider.id}
              className="border-t border-border first:border-t-0"
            >
              <button
                type="button"
                disabled={busy}
                onClick={() => onEdit(provider)}
                className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-icon-sm py-2.5 text-left outline-hidden focus-visible:shadow-halo-button"
              >
                <Tile provider={provider} />
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <span className="text-body font-semibold [overflow-wrap:anywhere]">
                    {provider.name}
                  </span>
                  <span className="text-caption font-medium [overflow-wrap:anywhere] text-text-muted">
                    {protocolInfo(provider.protocol).badge} · {provider.model}
                  </span>
                </span>
                <StatusPill
                  tone={status.tone}
                  label={status.compactLabel}
                  className="max-w-1/2 shrink-0"
                />
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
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

export function FailureNotice({
  provider,
  next,
  busy,
  onFix,
}: {
  provider: AiProvider;
  /** Where parses go when this profile fails. */
  next: string;
  busy: boolean;
  onFix: (provider: AiProvider) => void;
}) {
  const language = useLanguage();
  const copy = LIST[language];
  return (
    <section
      aria-label={copy.failing}
      className="flex flex-wrap items-start gap-3 rounded-notice border border-danger/30 bg-danger-soft px-4 py-3.5"
    >
      <span
        aria-hidden="true"
        className="flex size-7.5 shrink-0 items-center justify-center rounded-icon-sm bg-surface text-danger"
      >
        <CircleAlert className="size-4" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
        <h2 className="text-body font-semibold [overflow-wrap:anywhere]">
          {failureTitle(provider, language)}
        </h2>
        <p className="text-small leading-[19px] [overflow-wrap:anywhere] text-text-2">
          {describeFailure(provider.lastCall!, provider.timeoutMs, language)}{' '}
          {next}
        </p>
      </div>
      <Button
        variant="danger-solid"
        size="sm"
        disabled={busy}
        onClick={() => onFix(provider)}
        className="ml-auto shrink-0 max-md:h-11"
      >
        {needsNewKey(provider.lastCall!) ? copy.updateKey : copy.edit}
      </Button>
    </section>
  );
}
