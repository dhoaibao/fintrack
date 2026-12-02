import { useSyncExternalStore } from 'react';

// "Below 768px" in docs/DESIGN.md, "Layout of the redesign".
const PHONE = '(max-width: 767px)';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const isPhone = () => window.matchMedia(PHONE).matches;

/** Whether the viewport has the width of a phone in the redesign. */
export function usePhoneViewport(): boolean {
  return useSyncExternalStore(subscribe, isPhone, () => false);
}
