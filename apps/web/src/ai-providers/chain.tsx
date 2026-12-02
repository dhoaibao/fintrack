/** The fallback chain, which a drag reorders; the rule engine stays last. */
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { AiProvider } from '@fintrack/shared';
import { cn } from '@fintrack/ui';
import { ArrowRight, GripVertical } from 'lucide-react';
import type { ReactNode } from 'react';
import { CHAIN_NOTE, describeStatus, RULES_NOTE } from './copy.js';
import { moveId } from './order.js';
import { StatusPill } from './status-pill.js';

const INSTRUCTIONS =
  'Để đổi thứ tự, nhấn phím cách, dùng phím mũi tên để di chuyển, rồi nhấn phím cách lần nữa để đặt xuống. Nhấn Esc để hủy.';

/** What a screen reader hears, with names and places instead of ids. */
export function announcements(providers: readonly AiProvider[]): Announcements {
  const nameOf = (id: UniqueIdentifier) =>
    providers.find((provider) => provider.id === id)?.name ?? 'Nhà cung cấp';
  const placeOf = (id: UniqueIdentifier) =>
    `vị trí ${providers.findIndex((provider) => provider.id === id) + 1} trên ${providers.length}`;
  return {
    onDragStart: ({ active }) =>
      `Đã nhấc ${nameOf(active.id)}, ${placeOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} đang ở ${placeOf(over.id)}.`
        : `${nameOf(active.id)} đang ở ngoài chuỗi.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `Đã đặt ${nameOf(active.id)} ở ${placeOf(over.id)}.`
        : `Đã đặt ${nameOf(active.id)} về chỗ cũ.`,
    onDragCancel: ({ active }) => `Đã hủy, ${nameOf(active.id)} về chỗ cũ.`,
  };
}

function Place({
  position,
  className,
}: {
  position: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'flex size-[26px] shrink-0 items-center justify-center rounded-full text-small font-semibold',
        position === 1
          ? 'bg-brand-600 text-primary-foreground'
          : 'text-ink-600',
        position !== 1 && className,
      )}
    >
      {position}
    </span>
  );
}

function Grip() {
  return (
    <GripVertical
      aria-hidden="true"
      className="size-4 shrink-0 text-ink-400"
      strokeWidth={3}
    />
  );
}

/** Makes the whole of one profile's entry the thing that is dragged. */
function SortableEntry({
  id,
  disabled,
  className,
  children,
}: {
  id: string;
  disabled: boolean;
  className: string;
  children: (handle: {
    ref: (node: HTMLElement | null) => void;
    props: object;
    dragging: boolean;
  }) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
    disabled,
    attributes: { roleDescription: 'mục kéo được' },
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(className, isDragging && 'relative z-10')}
    >
      {children({
        ref: setActivatorNodeRef,
        props: { ...attributes, ...listeners },
        dragging: isDragging,
      })}
    </li>
  );
}

// A press and hold starts a drag, so it must not select text or open a menu.
const HANDLE =
  'touch-manipulation select-none outline-hidden [-webkit-touch-callout:none] focus-visible:shadow-button-ring aria-disabled:cursor-default';

/** S-AI-Desktop.dc.html:26-34. */
function CardEntry({
  provider,
  position,
  disabled,
}: {
  provider: AiProvider;
  position: number;
  disabled: boolean;
}) {
  const status = describeStatus(provider.lastCall);
  return (
    <SortableEntry
      id={provider.id}
      disabled={disabled}
      // 28px wider than the rule card, for the arrow: so the cards are equal.
      className="flex min-w-0 grow basis-[208px] items-center gap-2.5"
    >
      {({ ref, props, dragging }) => (
        <>
          <div
            ref={ref}
            {...props}
            className={cn(
              HANDLE,
              'flex min-w-0 flex-1 cursor-grab flex-col gap-2.5 self-stretch rounded-lg px-3 py-4',
              provider.enabled ? 'bg-ink-50' : 'bg-ink-100',
              provider.enabled &&
                status.tone === 'danger' &&
                'inset-ring-2 inset-ring-danger-border',
              dragging && 'cursor-grabbing shadow-legacy-overlay',
            )}
          >
            <span className="flex items-center gap-2">
              <Place position={position} className="bg-card" />
              <Grip />
            </span>
            <span className="truncate text-legacy-body font-semibold">
              {provider.name}
            </span>
            {provider.enabled ? (
              <StatusPill {...status} className="self-start px-2.5" />
            ) : (
              <StatusPill
                tone="neutral"
                label="Đã tắt"
                className="self-start px-2.5"
              />
            )}
          </div>
          <ArrowRight
            aria-hidden="true"
            className="size-[18px] shrink-0 text-ink-400"
            strokeWidth={2.4}
          />
        </>
      )}
    </SortableEntry>
  );
}

/** S-AI-Mobile.dc.html:21. */
function RowEntry({
  provider,
  position,
  disabled,
}: {
  provider: AiProvider;
  position: number;
  disabled: boolean;
}) {
  const status = describeStatus(provider.lastCall);
  return (
    <SortableEntry
      id={provider.id}
      disabled={disabled}
      className="border-b-2 border-ink-100"
    >
      {({ ref, props, dragging }) => (
        <div
          ref={ref}
          {...props}
          className={cn(
            HANDLE,
            'flex h-12 items-center gap-3 bg-card',
            dragging && 'rounded-md shadow-legacy-overlay',
          )}
        >
          <Place position={position} className="bg-ink-100" />
          <span className="min-w-0 flex-1 truncate text-body-sm font-semibold">
            {provider.name}
          </span>
          <span
            className={cn(
              'shrink-0 text-caption font-semibold',
              !provider.enabled || status.tone === 'neutral'
                ? 'text-ink-500'
                : status.tone === 'success'
                  ? 'text-success-fg'
                  : 'text-danger-fg',
            )}
          >
            {provider.enabled ? status.shortLabel : 'Đã tắt'}
          </span>
          <Grip />
        </div>
      )}
    </SortableEntry>
  );
}

export function Chain({
  providers,
  disabled,
  compact,
  onReorder,
}: {
  /** In the order that the screen shows. */
  providers: readonly AiProvider[];
  /** While a write is on its way. */
  disabled: boolean;
  /** The list of a phone, in place of the row of cards. */
  compact: boolean;
  onReorder: (ids: string[]) => void;
}) {
  const sensors = useSensors(
    // The distance lets a click, and the delay a swipe, not start a drag.
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const ids = providers.map(({ id }) => id);
  const Entry = compact ? RowEntry : CardEntry;
  const entries = providers.map((provider, index) => (
    <Entry
      key={provider.id}
      provider={provider}
      position={index + 1}
      disabled={disabled}
    />
  ));
  const rules = providers.length + 1;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{
        screenReaderInstructions: { draggable: INSTRUCTIONS },
        announcements: announcements(providers),
      }}
      onDragEnd={({ active, over }) => {
        const next = moveId(ids, String(active.id), over && String(over.id));
        if (next) onReorder(next);
      }}
    >
      <SortableContext
        items={ids}
        strategy={compact ? verticalListSortingStrategy : rectSortingStrategy}
      >
        {compact ? (
          <section className="rounded-xl bg-card px-4 py-1">
            <ol aria-label="Thứ tự dự phòng">
              {entries}
              <li className="flex h-12 items-center gap-3">
                <Place position={rules} className="bg-ink-100" />
                <span className="flex-1 text-body-sm font-semibold">
                  Bộ quy tắc
                </span>
                <span className="text-caption font-semibold text-ink-500">
                  Luôn có
                </span>
              </li>
            </ol>
          </section>
        ) : (
          <ol aria-label="Thứ tự dự phòng" className="flex flex-wrap gap-2.5">
            {entries}
            <li className="flex min-w-0 grow basis-[180px] flex-col gap-2.5 rounded-lg bg-ink-100 px-3 py-4">
              <span className="flex items-center">
                <Place position={rules} className="bg-card" />
              </span>
              <span className="text-legacy-body font-semibold">
                Bộ quy tắc có sẵn
              </span>
              <StatusPill
                tone="neutral"
                label="Luôn chạy được"
                className="self-start px-2.5"
              />
            </li>
          </ol>
        )}
      </SortableContext>
    </DndContext>
  );
}

/** What stands under the chain, in place of the sentence on the canvas. */
export function ChainNote() {
  return (
    <p className="text-small leading-[19px] text-ink-600">
      {CHAIN_NOTE} {RULES_NOTE}
    </p>
  );
}
