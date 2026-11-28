import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

const DELAY_MS = 500;

/**
 * Handlers for a button that does one thing when clicked and another when held
 * for half a second.
 */
export function useLongPress(onClick: () => void, onLongPress: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false);
  const cancel = () => clearTimeout(timer.current);

  useEffect(() => cancel, []);

  return {
    onPointerDown: (event: PointerEvent) => {
      if (event.button !== 0) return;
      held.current = false;
      cancel();
      timer.current = setTimeout(() => {
        held.current = true;
        onLongPress();
      }, DELAY_MS);
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    // Holding a touch screen would otherwise open a menu.
    onContextMenu: (event: MouseEvent) => event.preventDefault(),
    onClick: (event: MouseEvent) => {
      cancel();
      const afterHold = held.current;
      held.current = false;
      // The click that ends a hold does nothing. A click from the keyboard,
      // which counts no presses, always works.
      if (afterHold && event.detail !== 0) return;
      onClick();
    },
  };
}
