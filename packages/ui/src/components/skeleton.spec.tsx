import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { Skeleton } from './skeleton.js';

const draw = (element: ReactElement) =>
  render(element).container.firstElementChild!;

describe('Skeleton', () => {
  it('is decorative and stops moving for reduced motion', () => {
    const skeleton = draw(<Skeleton className="h-24" />);

    expect(skeleton.getAttribute('aria-hidden')).toBe('true');
    expect(skeleton.className.split(' ')).toEqual(
      expect.arrayContaining([
        'animate-skeleton',
        'motion-reduce:animate-none',
        'bg-surface-3',
        'h-24',
      ]),
    );
  });

  it.each([
    ['block', 'rounded-icon'],
    ['circle', 'rounded-full'],
    ['line', 'rounded-badge'],
  ] as const)('draws a %s with %s', (shape, radius) => {
    expect(draw(<Skeleton shape={shape} />).className.split(' ')).toContain(
      radius,
    );
  });

  it('gives a line a height of its own', () => {
    expect(draw(<Skeleton shape="line" />).className.split(' ')).toContain(
      'h-3',
    );
  });
});
