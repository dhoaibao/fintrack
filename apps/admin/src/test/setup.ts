import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeAll } from 'vitest';

configure({ asyncUtilTimeout: 3000 });

if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'scrollTo', {
    value: () => {},
    writable: true,
    configurable: true,
  });
  // jsdom has no matchMedia. This one answers a width query from
  // window.innerWidth and no other query; a "resize" event tells its listeners.
  Object.defineProperty(window, 'matchMedia', {
    value: (media: string) => {
      const width = /\((min|max)-width: (\d+)px\)/.exec(media);
      return {
        media,
        get matches() {
          if (!width) return false;
          const edge = Number(width[2]);
          return width[1] === 'min'
            ? window.innerWidth >= edge
            : window.innerWidth <= edge;
        },
        addEventListener: (_type: string, listener: () => void) =>
          window.addEventListener('resize', listener),
        removeEventListener: (_type: string, listener: () => void) =>
          window.removeEventListener('resize', listener),
      } as unknown as MediaQueryList;
    },
    writable: true,
    configurable: true,
  });
}

if (typeof Element !== 'undefined') {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {};
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {};
  }
}

afterEach(cleanup);

// `bun test` always has a global `beforeAll`, so Testing Library turns React's
// act warnings on. Vitest had none, and they stayed off (ADR-102).
beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
});
