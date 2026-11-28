import {
  aiProviderSchema,
  aiProvidersSchema,
  createAiProviderInputSchema,
  reorderAiProvidersInputSchema,
  updateAiProviderInputSchema,
  type CreateAiProviderInput,
  type ReorderAiProvidersInput,
  type UpdateAiProviderInput,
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
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { AiProviderService } from './ai-provider.service.js';

@Controller('workspaces/:workspaceId/ai-providers')
@UseGuards(WorkspaceGuard)
export class AiProviderController {
  constructor(private readonly providerService: AiProviderService) {}

  @Get()
  async list(@Param('workspaceId') workspaceId: string) {
    const providers = await this.providerService.list(workspaceId);
    return z.encode(aiProvidersSchema, { providers });
  }

  @Post()
  async create(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: createAiProviderInputSchema }) body: CreateAiProviderInput,
  ) {
    const created = await this.providerService.create(
      workspaceId,
      session.user.id,
      body,
    );
    return z.encode(aiProviderSchema, created);
  }

  // Before the route of one profile, which would otherwise take "order" as an id.
  @Put('order')
  async reorder(
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: reorderAiProvidersInputSchema })
    body: ReorderAiProvidersInput,
  ) {
    const providers = await this.providerService.reorder(workspaceId, body.ids);
    return z.encode(aiProvidersSchema, { providers });
  }

  @Put(':providerId')
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('providerId') providerId: string,
    @Body({ schema: updateAiProviderInputSchema }) body: UpdateAiProviderInput,
  ) {
    const updated = await this.providerService.update(
      workspaceId,
      providerId,
      body,
    );
    return z.encode(aiProviderSchema, updated);
  }

  @Delete(':providerId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('providerId') providerId: string,
  ): Promise<void> {
    await this.providerService.delete(workspaceId, providerId);
  }
}
