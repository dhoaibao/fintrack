import {
  HttpStatus,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { AppError } from '../common/errors/app-error.js';

const LIMIT = 30;
const WINDOW_MS = 60_000;

/**
 * Lets a signed-in user make 30 requests in any 60 seconds. It runs after the
 * workspace guard and before validation, so an invalid request counts too, and a
 * refused one does not. The counts live in this process: a restart clears them,
 * and they hold only while there is one API process.
 */
@Injectable()
export class QuickAddRateLimitGuard implements CanActivate {
  private readonly requestTimes = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const { session } = context
      .switchToHttp()
      .getRequest<{ session: { user: { id: string } } }>();
    const userId = session.user.id;

    // A monotonic clock, so that setting the system clock changes nothing.
    const now = performance.now();
    const recent = (this.requestTimes.get(userId) ?? []).filter(
      (time) => now - time < WINDOW_MS,
    );
    const allowed = recent.length < LIMIT;
    if (allowed) recent.push(now);
    this.requestTimes.set(userId, recent);

    if (!allowed) {
      throw new AppError(
        'RATE_LIMITED',
        HttpStatus.TOO_MANY_REQUESTS,
        'Too many quick-add requests',
      );
    }
    return true;
  }
}
