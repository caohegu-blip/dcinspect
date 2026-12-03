import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { LocalizedHttpException } from '../../common/interfaces/localized-exception';
import { Reflector } from '@nestjs/core';
import type { LocalRole } from './auth.service';
import { ROLES_KEY } from './auth.decorators';

@Injectable()
export class LocalRolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const allowedRoles = this.reflector.getAllAndOverride<LocalRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!allowedRoles || allowedRoles.length === 0) return true;

    const request = context.switchToHttp().getRequest<{
      userContext?: { role?: LocalRole };
    }>();
    if (request.userContext?.role && allowedRoles.includes(request.userContext.role)) {
      return true;
    }
    throw new LocalizedHttpException('errors.forbidden', {}, HttpStatus.FORBIDDEN);
  }
}
