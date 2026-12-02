import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { LocalizedHttpException } from '../../common/interfaces/localized-exception';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { AuthService, type LocalUser } from './auth.service';
import { IS_PUBLIC_KEY } from './auth.decorators';

type LocalRequest = {
  headers: Record<string, string | string[] | undefined>;
  method?: string;
  originalUrl?: string;
  userContext?: LocalUser;
};

@Injectable()
export class LocalAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly authService: AuthService,
    private readonly reflector?: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector?.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<LocalRequest>();
    const value = request.headers.authorization;
    const authorization = Array.isArray(value) ? value[0] : value;
    if (!authorization?.startsWith('Bearer ')) {
      throw new LocalizedHttpException('errors.authMissing', {}, HttpStatus.UNAUTHORIZED);
    }

    try {
      const payload = await this.jwtService.verifyAsync<{ sub?: string; sessionVersion?: number }>(
        authorization.slice('Bearer '.length),
      );
      if (!payload.sub) throw new LocalizedHttpException('errors.authInvalid', {}, HttpStatus.UNAUTHORIZED);
      request.userContext = await this.authService.getCurrentUser(payload.sub, payload.sessionVersion);
      const path = request.originalUrl?.split('?')[0];
      const forcedPasswordRoute = (request.method === 'GET' && path === '/api/auth/me')
        || (request.method === 'POST' && path === '/api/auth/change-password');
      if (request.userContext.mustChangePassword && !forcedPasswordRoute && request.originalUrl) {
        throw new LocalizedHttpException('errors.passwordChangeRequired', {}, HttpStatus.FORBIDDEN);
      }
      return true;
    } catch (error) {
      if (error instanceof LocalizedHttpException) throw error;
      throw new LocalizedHttpException('errors.authExpired', {}, HttpStatus.UNAUTHORIZED);
    }
  }
}
