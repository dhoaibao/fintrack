import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from './app.js';

describe('App', () => {
  it('renders the product heading', () => {
    expect(renderToStaticMarkup(<App />)).toContain('<h1>FinTrack</h1>');
  });
});
