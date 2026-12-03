/** The color square of a wallet, with its initial. */
import type { Wallet } from '@fintrack/shared';
import { cn } from '@fintrack/ui';
import { walletLook } from '../overview/visuals.js';

export function WalletTile({
  wallet,
  size = 'md',
}: {
  wallet: Pick<Wallet, 'name' | 'type' | 'color'>;
  size?: 'sm' | 'md';
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex flex-none items-center justify-center rounded-icon text-body font-bold text-on-wallet',
        size === 'sm' ? 'size-9' : 'size-10',
        walletLook(wallet).fill,
      )}
    >
      {wallet.type === 'cash' ? '₫' : Array.from(wallet.name)[0]?.toUpperCase()}
    </span>
  );
}
