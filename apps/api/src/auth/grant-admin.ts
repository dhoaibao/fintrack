// Makes the first admin, from the server (docs/runbooks/grant-admin.md):
//   node dist/auth/grant-admin.js <email>
// It needs DATABASE_URL alone and starts no HTTP server. It prints ids, never
// the address.
import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AdminUsersModule } from '../admin/admin-users.module.js';
import { AdminUsersService } from '../admin/admin-users.service.js';
import { AppError } from '../common/errors/app-error.js';
import { describeForLog } from '../common/errors/describe-for-log.js';
import { DatabaseModule } from '../database/database.module.js';
import { UserAccountsService } from './user-accounts.service.js';

@Module({ imports: [DatabaseModule, AdminUsersModule] })
class GrantAdminModule {}

async function grantAdmin(email: string): Promise<boolean> {
  const app = await NestFactory.createApplicationContext(GrantAdminModule, {
    logger: ['error'],
  });
  try {
    const userId = await app.get(UserAccountsService).findIdByEmail(email);
    if (!userId) {
      console.error('No account has this email address.');
      return false;
    }
    const changed = await app
      .get(AdminUsersService)
      .act('grant-admin', null, userId);
    console.log(
      changed
        ? `Granted the admin role to user ${userId}.`
        : `User ${userId} is an admin already.`,
    );
    return true;
  } catch (error) {
    // A rule's message names no one; anything else is described without it.
    console.error(
      error instanceof AppError ? error.message : describeForLog(error),
    );
    return false;
  } finally {
    await app.close();
  }
}

const [email] = process.argv.slice(2);
if (!email) {
  console.error('Usage: node dist/auth/grant-admin.js <email>');
  process.exitCode = 1;
} else {
  process.exitCode = (await grantAdmin(email)) ? 0 : 1;
}
