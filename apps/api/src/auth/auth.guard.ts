import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Permission } from '@ecole/shared';
import { AuthService } from './auth.service.js';
import { SESSION_COOKIE, type AuthenticatedRequest, type SessionPayload } from './auth.types.js';
import {
  ALLOW_TEMPORARY_PASSWORD_KEY,
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
  PLATFORM_ADMIN_KEY,
} from './decorators.js';

const SESSION_EXPIRED = 'Session expirée, reconnectez-vous';
const FORBIDDEN = "Vous n'avez pas accès à cette page";

/**
 * Garde global : session (cookie httpOnly), mot de passe provisoire, puis droits.
 * La personne, son rattachement et son rôle sont relus en base à chaque requête :
 * un compte désactivé ou un rôle modifié prend effet immédiatement.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const meta = <T>(key: string) => this.reflector.getAllAndOverride<T | undefined>(key, targets);
    if (meta<boolean>(IS_PUBLIC_KEY)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token: unknown = request.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string')
      throw new UnauthorizedException({ message: 'Connexion requise' });

    let payload: SessionPayload;
    try {
      payload = await this.jwt.verifyAsync<SessionPayload>(token);
    } catch {
      throw new UnauthorizedException({ message: SESSION_EXPIRED });
    }

    const user = await this.auth.loadSessionUser(payload.sub, payload.sid ?? null);
    if (!user) throw new UnauthorizedException({ message: SESSION_EXPIRED });
    request.user = user;

    if (user.mustChangePassword && !meta<boolean>(ALLOW_TEMPORARY_PASSWORD_KEY)) {
      throw new ForbiddenException({
        message: 'Changez votre mot de passe provisoire pour continuer',
      });
    }
    if (meta<boolean>(PLATFORM_ADMIN_KEY) && !user.isPlatformAdmin) {
      throw new ForbiddenException({ message: FORBIDDEN });
    }
    const required = meta<Permission[]>(PERMISSIONS_KEY);
    if (required) {
      if (!user.school)
        throw new ForbiddenException({ message: 'Choisissez une école pour continuer' });
      if (!required.every((p) => user.permissions.includes(p))) {
        throw new ForbiddenException({ message: FORBIDDEN });
      }
    }
    return true;
  }
}
