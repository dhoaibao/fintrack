import { Module } from '@nestjs/common';
import { UserDirectoryService } from './user-directory.service.js';

@Module({
  providers: [UserDirectoryService],
  exports: [UserDirectoryService],
})
export class UserDirectoryModule {}
