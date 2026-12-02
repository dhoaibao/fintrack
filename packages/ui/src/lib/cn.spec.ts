import { describe, expect, it } from 'vitest';
import { cn } from './cn.js';

describe('cn', () => {
  it.each([
    ['text-legacy-body', 'text-ink-500'],
    ['text-caption', 'text-success-fg'],
    ['text-body-sm', 'text-card'],
    ['shadow-focus-ring', 'text-legacy-h1'],
    ['text-body', 'text-text-2'],
    ['text-h1', 'text-text'],
    ['text-card-title', 'text-success'],
    ['text-overline', 'text-text-muted'],
    ['shadow-card', 'bg-surface'],
    ['border-border', 'rounded-card'],
    ['shadow-popover', 'bg-surface'],
    ['shadow-halo-error', 'bg-danger-soft'],
    ['rounded-sheet', 'bg-backdrop'],
    ['shadow-add', 'bg-primary'],
    ['rounded-fab', 'bg-primary-soft-strong'],
  ])('keeps both %s and %s', (first, second) => {
    expect(cn(first, second)).toBe(`${first} ${second}`);
  });

  it.each([
    ['text-legacy-body', 'text-legacy-h1'],
    ['text-body-sm', 'text-caption'],
    ['text-ink-500', 'text-success-fg'],
    ['shadow-legacy-overlay', 'shadow-nav'],
    ['shadow-button-ring', 'shadow-focus-ring'],
    ['animate-skeleton', 'animate-button-spin'],
    ['animate-button-spin', 'animate-toast-countdown'],
    ['bg-secondary', 'bg-brand-600'],
    ['rounded-xl', 'rounded-full'],
    ['text-body', 'text-h2'],
    ['text-legacy-body', 'text-amount'],
    ['text-text', 'text-text-muted'],
    ['rounded-card', 'rounded-control'],
    ['rounded-xl', 'rounded-sheet'],
    ['rounded-icon', 'rounded-icon-sm'],
    ['shadow-card', 'shadow-overlay'],
    ['shadow-legacy-overlay', 'shadow-card'],
    ['shadow-popover', 'shadow-halo-field'],
    ['shadow-halo-button', 'shadow-halo-error'],
    ['shadow-legacy-knob', 'shadow-card'],
    ['shadow-knob', 'shadow-segment'],
    ['rounded-sheet', 'rounded-band'],
    ['shadow-card', 'shadow-add'],
    ['rounded-control', 'rounded-fab'],
  ])('lets the later class replace %s with %s', (first, second) => {
    expect(cn(first, second)).toBe(second);
  });

  it('drops falsy values', () => {
    expect(cn('px-4', false, undefined, null, { 'py-2': false })).toBe('px-4');
  });
});
