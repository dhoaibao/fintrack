import {
  createDebtInputSchema,
  debtPaymentInputSchema,
  debtPlanInputSchema,
  debtPurchaseInputSchema,
  debtScheduleInputSchema,
  debtsViewSchema,
  updateDebtInputSchema,
  type CreateDebtInput,
  type DebtPaymentInput,
  type DebtPlanInput,
  type DebtPurchaseInput,
  type DebtScheduleInput,
  type UpdateDebtInput,
} from '@fintrack/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { DebtService } from './debt.service.js';

/** Every write but the delete answers with the new view. */
@Controller('workspaces/:workspaceId/debts')
@UseGuards(WorkspaceGuard)
export class DebtController {
  constructor(private readonly debts: DebtService) {}

  @Get()
  async view(@Param('workspaceId') workspaceId: string) {
    return z.encode(debtsViewSchema, await this.debts.view(workspaceId));
  }

  @Post()
  async create(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: createDebtInputSchema }) body: CreateDebtInput,
  ) {
    const view = await this.debts.create(workspaceId, session.user.id, body);
    return z.encode(debtsViewSchema, view);
  }

  @Put('plan')
  async setPlan(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: debtPlanInputSchema }) body: DebtPlanInput,
  ) {
    const view = await this.debts.setPlan(workspaceId, session.user.id, body);
    return z.encode(debtsViewSchema, view);
  }

  @Patch(':debtId')
  async update(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('debtId') debtId: string,
    @Body({ schema: updateDebtInputSchema }) body: UpdateDebtInput,
  ) {
    const view = await this.debts.update(
      workspaceId,
      session.user.id,
      debtId,
      body,
    );
    return z.encode(debtsViewSchema, view);
  }

  @Delete(':debtId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('debtId') debtId: string,
  ): Promise<void> {
    await this.debts.remove(workspaceId, session.user.id, debtId);
  }

  @Post(':debtId/purchases')
  async purchase(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('debtId') debtId: string,
    @Body({ schema: debtPurchaseInputSchema }) body: DebtPurchaseInput,
  ) {
    const view = await this.debts.purchase(
      workspaceId,
      session.user.id,
      debtId,
      body,
    );
    return z.encode(debtsViewSchema, view);
  }

  @Put(':debtId/schedule')
  async setSchedule(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('debtId') debtId: string,
    @Body({ schema: debtScheduleInputSchema }) body: DebtScheduleInput,
  ) {
    const view = await this.debts.setSchedule(
      workspaceId,
      session.user.id,
      debtId,
      body,
    );
    return z.encode(debtsViewSchema, view);
  }

  @Post(':debtId/payments')
  async pay(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('debtId') debtId: string,
    @Body({ schema: debtPaymentInputSchema }) body: DebtPaymentInput,
  ) {
    const view = await this.debts.pay(
      workspaceId,
      session.user.id,
      debtId,
      body,
    );
    return z.encode(debtsViewSchema, view);
  }
}
