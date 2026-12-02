import { Controls } from './controls.js';
import { Display } from './display.js';
import { Foundations } from './foundations.js';
import { Overlays } from './overlays.js';

export function Gallery() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 p-4">
      <h1 className="text-legacy-h1 font-bold">Trang xem thử component</h1>
      <Foundations />
      <Controls />
      <Display />
      <Overlays />
    </main>
  );
}
