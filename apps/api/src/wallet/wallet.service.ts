import { Injectable } from '@nestjs/common';
import type { Tx } from '../database/types.js';
import { wallets } from './wallet.schema.js';

@Injectable()
export class WalletService {
  async createDefaultWallet(tx: Tx, workspaceId: string) {
    const [wallet] = await tx
      .insert(wallets)
      .values({
        workspaceId,
        type: 'cash',
        name: 'Tiền mặt',
        openingBalance: 0n,
        creditLimit: null,
      })
      .returning();
    return wallet!;
  }
}
