import { Logger, Module } from '@nestjs/common';
import { UserDirectoryModule } from '../auth/user-directory.module.js';
import { CategoryModule } from '../category/category.module.js';
import { TransactionModule } from '../transaction/transaction.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { loadAiEnv } from '../config/env.js';
import { AiProviderController } from './ai-provider.controller.js';
import { AI_ENV, AiProviderService } from './ai-provider.service.js';
import { QuickAddRateLimitGuard } from './quick-add-rate-limit.guard.js';
import { QuickAddController } from './quick-add.controller.js';
import { QuickAddService } from './quick-add.service.js';

/** Read once, when the API starts. */
function createAiEnv() {
  const env = loadAiEnv();
  if (env.masterKey === null) {
    // Without the value, whatever it is.
    new Logger('AiProviders').warn(
      'AI_MASTER_KEY is not set to 64 hex characters: no provider key can be saved',
    );
  }
  return env;
}

@Module({
  imports: [
    UserDirectoryModule,
    WorkspaceAccessModule,
    WalletModule,
    CategoryModule,
    TransactionModule,
  ],
  controllers: [QuickAddController, AiProviderController],
  providers: [
    QuickAddService,
    QuickAddRateLimitGuard,
    { provide: AI_ENV, useFactory: createAiEnv },
    AiProviderService,
  ],
})
export class AiModule {}
