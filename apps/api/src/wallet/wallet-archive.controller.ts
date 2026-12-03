import {
  walletArchiveInputSchema,
  walletArchivePreviewSchema,
  walletArchiveResultSchema,
  walletSchema,
  type WalletArchiveInput,
} from '@fintrack/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { WalletArchiveService } from './wallet-archive.service.js';

@Controller('workspaces/:workspaceId/wallets/:walletId')
@UseGuards(WorkspaceGuard)
export class WalletArchiveController {
  constructor(private readonly archives: WalletArchiveService) {}

  @Get('archive')
  async preview(
    @Param('workspaceId') workspaceId: string,
    @Param('walletId') walletId: string,
  ) {
    const preview = await this.archives.preview(workspaceId, walletId);
    return z.encode(walletArchivePreviewSchema, preview);
  }

  @Post('archive')
  @HttpCode(HttpStatus.OK)
  async archive(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('walletId') walletId: string,
    @Body({ schema: walletArchiveInputSchema }) body: WalletArchiveInput,
  ) {
    const result = await this.archives.archive(
      workspaceId,
      session.user.id,
      walletId,
      body,
    );
    return z.encode(walletArchiveResultSchema, result);
  }

  @Post('restore')
  @HttpCode(HttpStatus.OK)
  async restore(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('walletId') walletId: string,
  ) {
    const wallet = await this.archives.restore(
      workspaceId,
      session.user.id,
      walletId,
    );
    return z.encode(walletSchema, wallet);
  }
}
