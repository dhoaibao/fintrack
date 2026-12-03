import { Button } from '@fintrack/ui';
import { useEffect, useState } from 'react';
import { Components } from './components.js';
import { Controls } from './controls.js';
import { Dates } from './dates.js';
import { Display } from './display.js';
import { Foundations } from './foundations.js';
import { Overlays } from './overlays.js';
import { Pickers } from './pickers.js';

const THEMES = [
  ['light', 'Sáng'],
  ['dark', 'Tối'],
] as const;

export function Gallery() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  // On the page itself, so that what a component renders through a portal takes
  // the theme too. The product never sets it yet (ADR-043).
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  return (
    <div className="min-h-screen bg-bg text-text">
      <main className="mx-auto flex max-w-6xl flex-col gap-8 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-h1">Trang xem thử component</h1>
          <div role="group" aria-label="Giao diện" className="flex gap-2">
            {THEMES.map(([value, label]) => (
              <Button
                key={value}
                size="sm"
                variant={theme === value ? 'primary' : 'secondary'}
                aria-pressed={theme === value}
                onClick={() => setTheme(value)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        <Foundations />
        <Controls />
        <Pickers />
        <Dates />
        <Components />
        <Display />
        <Overlays />
      </main>
    </div>
  );
}
