import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { UserAccountsService } from '../auth/user-accounts.service.js';
import { loadAuthEnv } from '../config/env.js';

interface AdminRequest {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  session?: { user?: { id?: string } } | null;
}

/**
 * Who may use the admin routes (ADR-089). It runs after the global sign-in
 * check, and reads the account from the database on every request.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  private readonly adminOrigin = loadAuthEnv().ADMIN_ORIGIN;

  constructor(private readonly accounts: UserAccountsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Without an admin app there are no admin routes.
    if (this.adminOrigin === null) throw new NotFoundException();

    const request = context.switchToHttp().getRequest<AdminRequest>();
    const userId = request.session?.user?.id;
    if (!userId) throw new UnauthorizedException();

    // The main app is the same site as the admin app, so the cookie alone does
    // not stop a page of it from sending a request here.
    const site = request.headers['sec-fetch-site'];
    if (site !== undefined && site !== 'same-origin') {
      throw new ForbiddenException();
    }
    if (
      request.method !== 'GET' &&
      request.method !== 'HEAD' &&
      request.headers['origin'] !== this.adminOrigin
    ) {
      throw new ForbiddenException();
    }

    const actor = await this.accounts.stateOf(userId);
    if (actor?.role !== 'admin' || actor.disabled || !actor.emailVerified) {
      throw new ForbiddenException();
    }
    return true;
  }
}
