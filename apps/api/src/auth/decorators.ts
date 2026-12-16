import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Permission } from '@ecole/shared';
import type { AuthenticatedRequest } from './auth.types.js';

export const IS_PUBLIC_KEY = 'isPublic';
export const PERMISSIONS_KEY = 'permissions';
export const PLATFORM_ADMIN_KEY = 'platformAdmin';
export const ALLOW_TEMPORARY_PASSWORD_KEY = 'allowTemporaryPassword';

/** Route accessible sans connexion. Par défaut, toutes les routes exigent une session. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Route d'une école : exige une école active et toutes les permissions listées
 * dans le rôle de la personne pour cette école. Sans argument : être membre de l'école suffit.
 */
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

/** Route de la console plateforme (création des écoles). */
export const PlatformAdmin = () => SetMetadata(PLATFORM_ADMIN_KEY, true);

/** Route utilisable avant d'avoir remplacé le mot de passe provisoire. */
export const AllowTemporaryPassword = () => SetMetadata(ALLOW_TEMPORARY_PASSWORD_KEY, true);

/** Utilisateur connecté (avec son école active) pour filtrer les données. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
