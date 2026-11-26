import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Without the custom names of theme.css and styles.css, tailwind-merge takes
// "text-body" for a text color and drops it next to "text-ink-500".
const merge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'display',
        'h1',
        'h2',
        'h3',
        'body',
        'body-sm',
        'small',
        'caption',
      ],
      shadow: ['overlay', 'nav', 'fab', 'focus-ring', 'button-ring'],
      animate: ['skeleton', 'button-spin', 'toast-countdown'],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
