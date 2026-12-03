import type { Wallet } from '@fintrack/shared';

export const isActive = (wallet: Wallet) => wallet.archivedAt === null;

/**
 * The wallets that a picker offers: the active ones in their order, and any
 * archived one among `kept`, which the item being edited already holds
 * (ADR-066).
 */
export function pickableWallets(
  wallets: readonly Wallet[],
  ...kept: readonly (string | null | undefined)[]
): Wallet[] {
  return wallets.filter(
    (wallet) => isActive(wallet) || kept.includes(wallet.id),
  );
}
