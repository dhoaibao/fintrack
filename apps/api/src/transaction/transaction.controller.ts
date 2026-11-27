import {
  createTransactionInputSchema,
  transactionFilterSchema,
  transactionListSchema,
  transactionSchema,
  updateTransactionInputSchema,
  type CreateTransactionInput,
  type TransactionFilter,
  type UpdateTransactionInput,
} from '@fintrack/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { TransactionService } from './transaction.service.js';

@Controller('workspaces/:workspaceId/transactions')
@UseGuards(WorkspaceGuard)
export class TransactionController {
  constructor(private readonly transactionService: TransactionService) {}

  @Get()
  async list(
    @Param('workspaceId') workspaceId: string,
    @Query({ schema: transactionFilterSchema }) filter: TransactionFilter,
  ) {
    const days = await this.transactionService.list(workspaceId, filter);
    return z.encode(transactionListSchema, { days });
  }

  @Get(':transactionId')
  async get(
    @Param('workspaceId') workspaceId: string,
    @Param('transactionId') transactionId: string,
  ) {
    const transaction = await this.transactionService.get(
      workspaceId,
      transactionId,
    );
    return z.encode(transactionSchema, transaction);
  }

  @Post()
  async create(
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: createTransactionInputSchema })
    body: CreateTransactionInput,
  ) {
    const transaction = await this.transactionService.create(workspaceId, body);
    return z.encode(transactionSchema, transaction);
  }

  @Put(':transactionId')
  async replace(
    @Param('workspaceId') workspaceId: string,
    @Param('transactionId') transactionId: string,
    @Body({ schema: updateTransactionInputSchema })
    body: UpdateTransactionInput,
  ) {
    const transaction = await this.transactionService.replace(
      workspaceId,
      transactionId,
      body,
    );
    return z.encode(transactionSchema, transaction);
  }

  @Delete(':transactionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async softDelete(
    @Param('workspaceId') workspaceId: string,
    @Param('transactionId') transactionId: string,
  ): Promise<void> {
    await this.transactionService.softDelete(workspaceId, transactionId);
  }

  @Post(':transactionId/undo')
  @HttpCode(HttpStatus.OK)
  async undo(
    @Param('workspaceId') workspaceId: string,
    @Param('transactionId') transactionId: string,
  ) {
    const transaction = await this.transactionService.undo(
      workspaceId,
      transactionId,
    );
    return z.encode(transactionSchema, transaction);
  }
}
