import type { ReactNode } from 'react';
import { Sample, Section } from './section.js';

// Class names are written out in full: Tailwind finds them by text.
const COLORS = [
  ['bg', 'bg-bg'],
  ['surface', 'bg-surface'],
  ['surface-2', 'bg-surface-2'],
  ['surface-3', 'bg-surface-3'],
  ['border', 'bg-border'],
  ['border-strong', 'bg-border-strong'],
  ['text', 'bg-text'],
  ['text-2', 'bg-text-2'],
  ['text-muted', 'bg-text-muted'],
  ['primary', 'bg-primary'],
  ['primary-hover', 'bg-primary-hover'],
  ['primary-soft', 'bg-primary-soft'],
  ['on-primary', 'bg-on-primary'],
  ['band', 'bg-band'],
  ['success', 'bg-success'],
  ['success-soft', 'bg-success-soft'],
  ['warning', 'bg-warning'],
  ['warning-soft', 'bg-warning-soft'],
  ['warning-border', 'bg-warning-border'],
  ['danger', 'bg-danger'],
] as const;

const TINTS = [
  ['tint-blue', 'bg-tint-blue-bg text-tint-blue-fg'],
  ['tint-mint', 'bg-tint-mint-bg text-tint-mint-fg'],
  ['tint-violet', 'bg-tint-violet-bg text-tint-violet-fg'],
  ['tint-peach', 'bg-tint-peach-bg text-tint-peach-fg'],
  ['tint-pink', 'bg-tint-pink-bg text-tint-pink-fg'],
  ['tint-sky', 'bg-tint-sky-bg text-tint-sky-fg'],
  ['tint-green', 'bg-tint-green-bg text-tint-green-fg'],
  ['tint-amber', 'bg-tint-amber-bg text-tint-amber-fg'],
] as const;

const WALLETS = [
  ['wallet-indigo', 'bg-wallet-indigo'],
  ['wallet-magenta', 'bg-wallet-magenta'],
  ['wallet-teal', 'bg-wallet-teal'],
  ['wallet-slate', 'bg-wallet-slate'],
] as const;

const TYPE_SCALE = [
  ['text-display', 'text-display', '0'],
  ['text-h1', 'text-h1', 'Tiêu đề trang'],
  ['text-amount', 'text-amount', '0'],
  ['text-h2', 'text-h2', 'Tiêu đề phần'],
  ['text-card-title', 'text-card-title', 'Tiêu đề thẻ'],
  ['text-body', 'text-body', 'Nội dung và tên dòng'],
  ['text-small', 'text-small', 'Dòng phụ'],
  ['text-caption', 'text-caption', 'Chú thích'],
  ['text-overline', 'text-overline uppercase', 'Nhãn nhóm'],
] as const;

const RADII = [
  ['rounded-kbd', 'rounded-kbd'],
  ['rounded-badge', 'rounded-badge'],
  ['rounded-icon-sm', 'rounded-icon-sm'],
  ['rounded-control', 'rounded-control'],
  ['rounded-icon', 'rounded-icon'],
  ['rounded-notice', 'rounded-notice'],
  ['rounded-card', 'rounded-card'],
  ['rounded-sheet', 'rounded-sheet'],
  ['rounded-band', 'rounded-band'],
] as const;

export function Foundations() {
  return (
    <Section title="Nền tảng">
      <div className="grid gap-4 lg:grid-cols-2">
        <Sample id="foundations-light" className="min-w-0">
          <ThemePanel name="Sáng" />
        </Sample>
        <Sample id="foundations-dark" className="min-w-0">
          {/* On this wrapper, so that both themes stand side by side. */}
          <div data-theme="dark" className="h-full">
            <ThemePanel name="Tối" />
          </div>
        </Sample>
      </div>
    </Section>
  );
}

function ThemePanel({ name }: { name: string }) {
  return (
    <div className="flex h-full flex-col gap-6 rounded-card bg-bg p-4 text-text">
      <h3 className="text-h2">{name}</h3>

      <Group title="Màu">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {COLORS.map(([token, fill]) => (
            <Swatch key={token} token={token} fill={fill} />
          ))}
        </div>
      </Group>

      <Group title="Cặp màu nhạt">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TINTS.map(([token, pair]) => (
            <span
              key={token}
              className={`rounded-control px-2 py-3 text-center text-caption ${pair}`}
            >
              {token}
            </span>
          ))}
        </div>
      </Group>

      <Group title="Màu ví">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {WALLETS.map(([token, fill]) => (
            <Swatch key={token} token={token} fill={fill} />
          ))}
        </div>
      </Group>

      <Group title="Cỡ chữ">
        <dl className="flex flex-col gap-3">
          {TYPE_SCALE.map(([token, type, sample]) => (
            <div key={token} className="flex flex-col gap-1">
              <dt className="text-caption text-text-muted">{token}</dt>
              <dd className={type}>{sample}</dd>
            </div>
          ))}
        </dl>
      </Group>

      <Group title="Bo góc">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {RADII.map(([token, radius]) => (
            <div key={token} className="flex min-w-0 flex-col gap-1">
              <div
                className={`h-16 border border-border-strong bg-surface-3 ${radius}`}
              />
              <span className="text-caption break-words">{token}</span>
            </div>
          ))}
        </div>
      </Group>

      <Group title="Độ nổi">
        <div className="grid gap-6 pb-6 sm:grid-cols-2">
          <div className="rounded-card border border-border bg-surface p-4 text-body shadow-card">
            shadow-card
          </div>
          {/* In Dark an overlay is lighter than a card and has a stroke. */}
          <div className="rounded-card bg-surface p-4 text-body shadow-overlay dark:border dark:border-border-strong dark:bg-surface-2">
            shadow-overlay
          </div>
        </div>
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h4 className="text-overline text-text-muted uppercase">{title}</h4>
      {children}
    </div>
  );
}

function Swatch({ token, fill }: { token: string; fill: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div
        className={`h-12 rounded-control border border-border-strong ${fill}`}
      />
      <span className="text-caption break-words">{token}</span>
    </div>
  );
}
