import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Card } from './card.js';

const classesOf = (text: string) => screen.getByText(text).className.split(' ');

describe('Card', () => {
  it('has a stroke, a shadow, and 20px of padding', () => {
    render(<Card>Số dư</Card>);

    expect(classesOf('Số dư')).toEqual(
      expect.arrayContaining([
        'rounded-card',
        'border-border',
        'bg-surface',
        'shadow-card',
        'p-5',
      ]),
    );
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
