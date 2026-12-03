import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Without the custom names of theme.css and styles.css, tailwind-merge takes
// "text-body" for a text color and drops it next to "text-text-2".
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
      ],
      animate: ['skeleton', 'button-spin', 'toast-countdown'],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
