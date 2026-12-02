import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Without the custom names of theme.css and styles.css, tailwind-merge takes
// "text-legacy-body" for a text color and drops it next to "text-ink-500".
const merge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'display',
        'h1',
        'amount',
        'h2',
        'card-title',
        'body',
        'overline',
        'legacy-h1',
        'legacy-h2',
        'h3',
        'legacy-body',
        'body-sm',
        'small',
        'caption',
      ],
      radius: [
        'kbd',
        'badge',
        'segment',
        'icon-sm',
        'control',
        'icon',
        'notice',
        'card',
        'fab',
        'sheet',
        'band',
      ],
      shadow: [
        'card',
        'overlay',
        'popover',
        'segment',
        'add',
        'knob',
        'halo-field',
        'halo-button',
        'halo-error',
        'legacy-overlay',
        'legacy-knob',
        'nav',
        'fab',
        'focus-ring',
        'button-ring',
      ],
      animate: ['skeleton', 'button-spin', 'toast-countdown'],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
