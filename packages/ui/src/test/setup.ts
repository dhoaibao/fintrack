import { cleanup } from '@testing-library/react';
import { afterEach, beforeAll } from 'vitest';

afterEach(cleanup);

// jsdom has no matchMedia. This one answers a "max-width" query from
// window.innerWidth, and a "resize" event tells its listeners to read it again.
window.matchMedia = (media: string) => {
  const maxWidth = Number(/max-width: (\d+)px/.exec(media)?.[1]);

  return {
    media,
    get matches() {
      return window.innerWidth <= maxWidth;
    },
    addEventListener: (_type: string, listener: () => void) =>
      window.addEventListener('resize', listener),
    removeEventListener: (_type: string, listener: () => void) =>
      window.removeEventListener('resize', listener),
  } as unknown as MediaQueryList;
};

// `bun test` always has a global `beforeAll`, so Testing Library turns React's
// act warnings on. Vitest had none, and they stayed off (ADR-102).
beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
});
