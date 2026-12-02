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
import { Card, cn } from '@fintrack/ui';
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

function Place({ position }: { position: number }) {
  return (
    <span className="flex size-5.5 shrink-0 items-center justify-center rounded-badge bg-surface-2 text-caption font-bold text-text-2">
      {position}
    </span>
  );
}

function Grip() {
  return (
    <GripVertical
      aria-hidden="true"
      className="size-4 shrink-0 text-text-muted"
      strokeWidth={2}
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
  'touch-manipulation select-none outline-hidden [-webkit-touch-callout:none] focus-visible:shadow-halo-button aria-disabled:cursor-default';

function badgeOf(provider: AiProvider) {
  if (!provider.enabled) return { tone: 'neutral' as const, label: 'Đã tắt' };
  const { tone, compactLabel } = describeStatus(provider.lastCall);
  return { tone, label: compactLabel };
}

/** A profile as a tile of the row from 768px, with the arrow to the next. */
function CardEntry({
  provider,
  position,
  disabled,
}: {
  provider: AiProvider;
  position: number;
  disabled: boolean;
}) {
  return (
    <SortableEntry
      id={provider.id}
      disabled={disabled}
      className="flex min-w-0 grow basis-60 items-center gap-2.5"
    >
      {({ ref, props, dragging }) => (
        <>
          <div
            ref={ref}
            {...props}
            className={cn(
              HANDLE,
              'flex min-h-12 min-w-0 flex-1 cursor-grab flex-wrap items-center gap-x-2.5 gap-y-1 self-stretch rounded-[12px] border border-border bg-surface-2 px-3.5 py-3',
              dragging && 'cursor-grabbing shadow-overlay',
            )}
          >
            <Grip />
            <span className="flex size-5.5 shrink-0 items-center justify-center rounded-badge bg-surface text-caption font-bold text-text-2">
              {position}
            </span>
            {/* Its own width first, so that the badge wraps before it. */}
            <span className="min-w-0 flex-auto text-body font-semibold [overflow-wrap:anywhere] text-text">
              {provider.name}
            </span>
            <StatusPill {...badgeOf(provider)} />
          </div>
          <ArrowRight
            aria-hidden="true"
            className="size-4 shrink-0 text-text-muted"
            strokeWidth={2}
          />
        </>
      )}
    </SortableEntry>
  );
}

/** A profile as a row of a phone. */
function RowEntry({
  provider,
  position,
  disabled,
}: {
  provider: AiProvider;
  position: number;
  disabled: boolean;
}) {
  return (
    <SortableEntry
      id={provider.id}
      disabled={disabled}
      className="border-b border-border"
    >
      {({ ref, props, dragging }) => (
        <div
          ref={ref}
          {...props}
          className={cn(
            HANDLE,
            'flex min-h-13 items-center gap-3 bg-surface py-2',
            dragging && 'rounded-icon-sm shadow-overlay',
          )}
        >
          <span className="flex shrink-0 items-center gap-2">
            <Grip />
            <Place position={position} />
          </span>
          <span className="min-w-0 flex-1 text-body font-semibold [overflow-wrap:anywhere]">
            {provider.name}
          </span>
          <StatusPill {...badgeOf(provider)} className="max-w-1/2" />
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
  /** The rows of a phone, in place of the row of tiles. */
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
          <Card padding="none" className="px-4 py-0.5">
            <ol aria-label="Thứ tự dự phòng">
              {entries}
              <li className="flex min-h-13 items-center gap-3 py-2">
                <span className="flex shrink-0 items-center gap-2">
                  <span aria-hidden="true" className="size-4" />
                  <Place position={providers.length + 1} />
                </span>
                <span className="flex-1 text-body font-semibold">
                  Bộ quy tắc
                </span>
                <span className="text-caption font-semibold text-text-muted">
                  Luôn có
                </span>
              </li>
            </ol>
          </Card>
        ) : (
          <ol aria-label="Thứ tự dự phòng" className="flex flex-wrap gap-2.5">
            {entries}
            <li className="flex min-h-12 flex-col justify-center rounded-badge bg-surface-2 px-3.5 py-2">
              <span className="text-caption font-semibold text-text-2">
                Bộ quy tắc có sẵn
              </span>
              <span className="text-caption font-medium text-text-muted">
                Luôn chạy được
              </span>
            </li>
          </ol>
        )}
      </SortableContext>
    </DndContext>
  );
}

/** What stands under the chain. */
export function ChainNote() {
  return (
    <p className="text-caption leading-[18px] font-medium text-text-muted">
      {CHAIN_NOTE} {RULES_NOTE}
    </p>
  );
}
