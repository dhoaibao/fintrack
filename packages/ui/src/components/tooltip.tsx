import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import type { ReactElement, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { floatingSurface } from './floating-layer.js';
import { RedesignScope } from './redesign-scope.js';

export type TooltipRow = {
  label: string;
  value: ReactNode;
  /** The fill of the square before the label, as its series has in the chart. */
  swatchClassName?: string;
};

type TextForm = {
  /** A short line about the trigger. */
  text: string;
  title?: never;
  rows?: never;
  note?: never;
};

type ChartForm = {
  text?: never;
  /** What the values are of, such as a month. */
  title: string;
  rows: readonly TooltipRow[];
  /** Under a line, after the values. */
  note?: ReactNode;
};

export type TooltipProps = {
  /** The element it describes. It has to take the focus. */
  trigger: ReactElement;
} & (TextForm | ChartForm);

function Values({ title, rows, note }: ChartForm) {
  // The spaces keep the words apart in the description of the trigger.
  return (
    <>
      <span className="font-bold text-text">{title}</span>{' '}
      {rows.map((row) => (
        <span key={row.label} className="flex justify-between gap-4">
          <span className="flex items-center gap-1.5">
            {row.swatchClassName ? (
              <span
                aria-hidden="true"
                className={cn('size-2 rounded-[2px]', row.swatchClassName)}
              />
            ) : null}
            {row.label}
          </span>{' '}
          <span className="font-semibold whitespace-nowrap text-text tabular-nums">
            {row.value}
          </span>{' '}
        </span>
      ))}
      {note ? (
        <span className="border-t border-border pt-1.5 font-semibold text-text">
          {note}
        </span>
      ) : null}
    </>
  );
}

/**
 * The tooltip of the redesign (ADR-044), on focus and on hover: a dark line of
 * text, or the values of a point of a chart. A touch does not open it, so what
 * it says has to be readable elsewhere on a phone.
 */
export function Tooltip({ trigger, ...content }: TooltipProps) {
  const chart = content.text === undefined;

  return (
    // Its own, so that an app needs none around it.
    <TooltipPrimitive.Provider>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{trigger}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side="top"
            sideOffset={chart ? 6 : 0}
            className={
              chart
                ? cn(
                    floatingSurface,
                    'flex min-w-47.5 flex-col gap-1.5 px-3.5 py-3 text-caption leading-[17px] font-medium text-text-2',
                  )
                : 'z-50 max-w-(--radix-tooltip-content-available-width) rounded-icon-sm bg-text px-2.5 py-1.5 text-caption font-semibold text-bg'
            }
          >
            {/* Inside the content: the portal hands its ref to its own child. */}
            <RedesignScope>
              {content.text === undefined ? (
                <Values {...content} />
              ) : (
                content.text
              )}
            </RedesignScope>
            {chart ? null : (
              <TooltipPrimitive.Arrow
                width={11}
                height={6}
                className="fill-text"
              />
            )}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
