import { describe, expect, it } from 'vitest';
import { cn } from './cn.js';

describe('cn', () => {
  it.each([
    ['text-body', 'text-ink-500'],
    ['text-caption', 'text-success-fg'],
    ['text-body-sm', 'text-card'],
    ['shadow-focus-ring', 'text-h1'],
  ])('keeps both %s and %s', (first, second) => {
    expect(cn(first, second)).toBe(`${first} ${second}`);
  });

  it.each([
    ['text-body', 'text-h1'],
    ['text-body-sm', 'text-caption'],
    ['text-ink-500', 'text-success-fg'],
    ['shadow-overlay', 'shadow-nav'],
    ['shadow-button-ring', 'shadow-focus-ring'],
    ['animate-skeleton', 'animate-button-spin'],
    ['animate-button-spin', 'animate-toast-countdown'],
    ['bg-secondary', 'bg-primary'],
    ['rounded-xl', 'rounded-full'],
  ])('lets the later class replace %s with %s', (first, second) => {
    expect(cn(first, second)).toBe(second);
  });

  it('drops falsy values', () => {
    expect(cn('px-4', false, undefined, null, { 'py-2': false })).toBe('px-4');
  });
});
