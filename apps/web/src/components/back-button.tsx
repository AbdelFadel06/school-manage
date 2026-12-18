import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import type { AuthUser } from '@ecole/shared';
import { Button } from '@ecole/ui/components/button';
import { homePathFor } from '@/layouts/nav-items';

/** Page parente, quand il n'y a pas de page précédente (lien direct, application rouverte). */
function parentPath(pathname: string, home: string): string {
  const roles = /^(\/plateforme\/ecoles\/[^/]+)\/roles$/.exec(pathname);
  if (roles?.[1]) return roles[1];
  if (pathname.startsWith('/eleves/')) return '/eleves';
  if (pathname.startsWith('/notes/')) return '/notes';
  if (pathname.startsWith('/parametres/classes/')) return '/parametres/classes';
  return pathname.startsWith('/plateforme/') ? '/plateforme' : home;
}

/** Retour à la page précédente, dans l'en-tête. Absent de la page d'accueil. */
export function BackButton({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const home = homePathFor(user);
  if (pathname === home) return null;

  const goBack = () => {
    // React Router numérote les pages visitées : 0 = première page ouverte dans l'application.
    const { idx = 0 } = (window.history.state ?? {}) as { idx?: number };
    void (idx > 0 ? navigate(-1) : navigate(parentPath(pathname, home), { replace: true }));
  };

  return (
    <Button
      variant="ghost"
      aria-label={t('nav.back')}
      onClick={goBack}
      className="-ml-3 size-11 shrink-0 px-0 lg:w-auto lg:px-3"
    >
      <ArrowLeft className="size-5" aria-hidden="true" />
      <span className="hidden lg:inline">{t('nav.backShort')}</span>
    </Button>
  );
}
