import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { WorkspaceService } from './workspace.service.js';

interface AuthenticatedRequest {
  params?: Record<string, string | string[] | undefined>;
  session?: { user?: { id?: string } } | null;
  workspaceId?: string;
}

@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(private readonly workspaceService: WorkspaceService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.session?.user?.id;
    if (!userId) {
      throw new UnauthorizedException();
    }

    const rawWorkspaceId = request.params?.['workspaceId'];
    const workspaceId = Array.isArray(rawWorkspaceId)
      ? rawWorkspaceId[0]
      : rawWorkspaceId;
    if (
      !workspaceId ||
      !(await this.workspaceService.isMember(userId, workspaceId))
    ) {
      throw new ForbiddenException();
    }

    request.workspaceId = workspaceId;
    return true;
  }
}
