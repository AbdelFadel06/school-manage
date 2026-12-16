import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Permission } from '@ecole/shared/permissions';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { Skeleton } from '@ecole/ui/components/skeleton';
import { useCurrentUser } from './use-auth';

function FullPageMessage({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      {children}
    </div>
  );
}

interface RequireAuthProps {
  children: ReactNode;
  /** Pages d'une école (défaut) : une école doit être choisie. */
  school?: boolean;
  /** Permissions exigées (toutes). */
  permissions?: Permission[];
  /** Au moins une de ces permissions. */
  anyOf?: Permission[];
  /** Console plateforme. */
  platform?: boolean;
}

/**
 * Protège un groupe de pages : connecté, mot de passe provisoire remplacé, école choisie, droits.
 * (Le serveur vérifie de toute façon chaque requête : ceci ne fait qu'orienter l'utilisateur.)
 */
export function RequireAuth({
  children,
  school = true,
  permissions,
  anyOf,
  platform = false,
}: RequireAuthProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const me = useCurrentUser();

  if (me.isPending) {
    return (
      <FullPageMessage>
        <Skeleton className="h-6 w-1/2" aria-label={t('common.loading')} />
      </FullPageMessage>
    );
  }
  if (me.isError) {
    return (
      <FullPageMessage>
        <Alert variant="danger">
          <AlertDescription>{t('common.loadError')}</AlertDescription>
        </Alert>
        <Button onClick={() => void me.refetch()}>{t('common.retry')}</Button>
      </FullPageMessage>
    );
  }
  const user = me.data;
  if (!user) return <Navigate to="/connexion" replace state={{ from: location.pathname }} />;
  if (user.mustChangePassword) return <Navigate to="/mot-de-passe" replace />;

  if (platform && !user.isPlatformAdmin) return <Navigate to="/" replace />;
  if (school && !user.school) {
    if (user.memberships.length > 0) return <Navigate to="/choisir-ecole" replace />;
    if (user.isPlatformAdmin) return <Navigate to="/plateforme" replace />;
  }

  const allowed =
    (!permissions || permissions.every((p) => user.permissions.includes(p))) &&
    (!anyOf || anyOf.some((p) => user.permissions.includes(p)));
  if (!allowed) {
    return (
      <Alert variant="warning">
        <AlertDescription>{t('auth.forbidden')}</AlertDescription>
      </Alert>
    );
  }
  return <>{children}</>;
}
