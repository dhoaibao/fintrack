import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { RedesignScope } from './redesign-scope.js';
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
        'bg-ink-200',
        'h-24',
      ]),
    );
  });

  it.each([
    ['block', 'rounded-lg'],
    ['circle', 'rounded-full'],
    ['line', 'h-3'],
  ] as const)('shapes a %s with %s', (shape, expected) => {
    expect(draw(<Skeleton shape={shape} />).className.split(' ')).toContain(
      expected,
    );
  });

  it('keeps its older classes outside the redesign scope', () => {
    expect(draw(<Skeleton />).className).toBe(
      'block animate-skeleton bg-ink-200 motion-reduce:animate-none rounded-lg',
    );
  });

  it.each([
    ['block', 'rounded-icon'],
    ['circle', 'rounded-full'],
    ['line', 'rounded-badge'],
  ] as const)('draws a %s of the redesign with %s', (shape, radius) => {
    const skeleton = render(
      <RedesignScope>
        <Skeleton shape={shape} />
      </RedesignScope>,
    ).container.firstElementChild!;

    expect(skeleton.className.split(' ')).toEqual(
      expect.arrayContaining(['bg-surface-3', radius]),
    );
  });
});
