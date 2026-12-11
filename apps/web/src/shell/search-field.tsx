/** The search field of the sidebar and of a toolbar (ADR-049, ADR-084). */
import { cn, useCopy } from '@fintrack/ui';
import { Search } from 'lucide-react';
import { isApplePlatform } from '../lib/platform.js';
import { SHELL_COPY } from './copy.js';
import { useShell } from './shell-context.js';

/** Opens the command palette, which searches for the whole product. */
export function SearchField({ className }: { className?: string }) {
  const shell = useShell();
  const { search } = useCopy(SHELL_COPY);
  return (
    <button
      type="button"
      onClick={shell.openSearch}
      className={cn(
        'flex h-9.5 w-45 cursor-text items-center gap-2 rounded-control border border-border bg-surface pr-2 pl-3 text-small text-text-muted',
        'outline-hidden focus-visible:shadow-halo-button',
        className,
      )}
    >
      <Search aria-hidden="true" className="size-4" strokeWidth={2} />
      <span className="flex-1 text-left">{search}</span>
      <kbd
        aria-hidden="true"
        className="inline-flex h-5.5 items-center rounded-kbd bg-surface-2 px-1.5 font-sans text-overline tracking-normal"
      >
        {isApplePlatform() ? '⌘K' : 'Ctrl K'}
      </kbd>
    </button>
  );
}
