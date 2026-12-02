import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ReactElement } from 'react';
import { RedesignScope } from './redesign-scope.js';
import { Card } from './card.js';

const classesOf = (text: string) => screen.getByText(text).className.split(' ');

describe('Card', () => {
  it.each([
    ['default', ['bg-card', 'rounded-xl']],
    ['hero', ['bg-hero', 'text-hero-foreground', 'rounded-2xl']],
    ['income', ['bg-success-bg', 'rounded-xl']],
  ] as const)('draws the %s tone', (tone, expected) => {
    render(<Card tone={tone}>Số dư</Card>);

    expect(classesOf('Số dư')).toEqual(expect.arrayContaining([...expected]));
  });

  it('pads 24px unless told otherwise, with no border or shadow', () => {
    render(<Card>Số dư</Card>);

    expect(classesOf('Số dư')).toContain('p-6');
    expect(screen.getByText('Số dư').className).not.toMatch(/border|shadow/);
  });

  it('takes a padding choice and extra classes', () => {
    render(
      <Card padding="none" className="flex">
        Số dư
      </Card>,
    );

    expect(classesOf('Số dư')).toContain('flex');
    expect(screen.getByText('Số dư').className).not.toMatch(/\bp-\d/);
  });
});

describe('Card in the redesign', () => {
  const show = (card: ReactElement) =>
    render(<RedesignScope>{card}</RedesignScope>);

  it('keeps the old classes outside the scope', () => {
    render(<Card>Cũ</Card>);

    expect(screen.getByText('Cũ').className).toBe(
      'rounded-xl bg-card text-card-foreground p-6',
    );
  });

  it('has a stroke, a shadow, and 20px of padding', () => {
    show(<Card>Mới</Card>);

    expect(classesOf('Mới')).toEqual(
      expect.arrayContaining([
        'rounded-card',
        'border-border',
        'bg-surface',
        'shadow-card',
        'p-5',
      ]),
    );
  });

  it('leaves the hero card to its screen', () => {
    show(<Card tone="hero">Tổng</Card>);

    expect(classesOf('Tổng')).toContain('bg-hero');
  });
});
