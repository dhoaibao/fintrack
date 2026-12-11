import {
  createWalletInputSchema,
  reorderWalletsInputSchema,
  updateWalletInputSchema,
  walletSchema,
  type CreateWalletInput,
  type ReorderWalletsInput,
  type UpdateWalletInput,
} from '@fintrack/shared';
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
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

  @Put('order')
  async reorder(
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: reorderWalletsInputSchema }) body: ReorderWalletsInput,
  ) {
    await this.walletService.reorder(workspaceId, body.ids);
    return this.list(workspaceId);
  }

  @Patch(':walletId')
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('walletId') walletId: string,
    @Body({ schema: updateWalletInputSchema }) body: UpdateWalletInput,
    @Session() session: UserSession,
  ) {
    const saved = await this.walletService.update(
      workspaceId,
      walletId,
      body,
      session.user.id,
    );
    return z.encode(walletSchema, saved);
  }
}
