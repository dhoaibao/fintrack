import {
  createWalletInputSchema,
  walletSchema,
  type CreateWalletInput,
} from '@fintrack/shared';
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { WalletService } from './wallet.service.js';

@Controller('workspaces/:workspaceId/wallets')
@UseGuards(WorkspaceGuard)
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get()
  async list(@Param('workspaceId') workspaceId: string) {
    const items = await this.walletService.listWithBalances(workspaceId);
    return {
      wallets: items.map((wallet) => z.encode(walletSchema, wallet)),
    };
  }

  @Post()
  async create(
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: createWalletInputSchema }) body: CreateWalletInput,
  ) {
    const created = await this.walletService.create(workspaceId, body);
    return z.encode(walletSchema, created);
  }
}
