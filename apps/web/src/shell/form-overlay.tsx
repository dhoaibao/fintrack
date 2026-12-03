/** What the forms of the screens share: overlay, actions, notices, options. */
import type { Category, Wallet } from '@fintrack/shared';
import {
  AmountText,
  BottomSheet,
  Dialog,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogTitle,
  cn,
  type SelectOption,
} from '@fintrack/ui';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { walletLook } from '../overview/visuals.js';
import {
  getCategoryIcon,
  getCategoryTint,
} from '../transactions/category-visuals.js';

export function categoryOption(category: Category): SelectOption {
  const Icon = getCategoryIcon(category.icon);
  const tint = getCategoryTint(category.colorToken);
  return {
    value: category.id,
    label: category.name,
    leading: (
      <span
        aria-hidden="true"
        className={cn(
          'flex size-6 flex-none items-center justify-center rounded-segment',
          tint.bg,
          tint.fg,
        )}
      >
        <Icon className="size-3.5" strokeWidth={2} />
      </span>
    ),
  };
}

export function walletOption(wallet: Wallet): SelectOption {
  return {
    value: wallet.id,
    label: wallet.name,
    leading: (
      <span
        aria-hidden="true"
        className={cn(
          'size-2 flex-none rounded-[3px]',
          walletLook(wallet.type).fill,
        )}
      />
    ),
    trailing: (
      <AmountText
        amount={wallet.balance}
        className="text-small leading-[19px] font-semibold"
      />
    ),
  };
}

/** The actions of a form: at the end of a dialog, across a bottom sheet. */
export const FORM_ACTIONS =
  'max-md:mt-0 max-md:gap-2.5 max-md:border-t-0 max-md:pt-1 max-md:*:h-11 max-md:*:flex-1 max-md:*:text-body';

/** The box of a message in a form or on a screen; its colors say which. */
export const NOTICE = 'rounded-control px-3.5 py-2.5 text-small font-medium';

// Which of the two an overlay settled on as it opened; null outside one.
const SettledPhone = createContext<boolean | null>(null);

/**
 * Inside a FormOverlay, whether it opened as a phone's sheet; outside one,
 * whether the screen is a phone's.
 */
export function useOverlayPhone(): boolean {
  const settled = useContext(SettledPhone);
  const narrow = useMediaQuery(PHONE_QUERY);
  return settled ?? narrow;
}

/**
 * A 520px dialog, or a bottom sheet on a phone. Which of the two is settled as
 * it opens: turning a device must not throw away what was typed.
 */
export function FormOverlay({
  open,
  onOpenChange,
  title,
  hint,
  description,
  onCloseAutoFocus,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Shown under the title of the dialog. */
  hint: string | null;
  /** Without a hint, what a screen reader alone hears of the dialog. */
  description: string;
  /** For an overlay without a trigger, to say where the focus goes back to. */
  onCloseAutoFocus?: (event: Event) => void;
  children: ReactNode;
}) {
  const narrow = useMediaQuery(PHONE_QUERY);
  const [phone, setPhone] = useState(narrow);
  if (!open && phone !== narrow) setPhone(narrow);

  if (phone) {
    return (
      <BottomSheet
        title={title}
        open={open}
        onOpenChange={onOpenChange}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SettledPhone value={phone}>{children}</SettledPhone>
      </BottomSheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-[min(520px,calc(100%-3rem))]"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription
              className={
                hint
                  ? 'mt-0 text-small leading-[19px] text-text-muted'
                  : 'sr-only'
              }
            >
              {hint ?? description}
            </DialogDescription>
          </div>
          <DialogCloseButton />
        </div>
        <SettledPhone value={phone}>{children}</SettledPhone>
      </DialogContent>
    </Dialog>
  );
}
