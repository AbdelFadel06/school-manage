import { useEffect, useRef } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { cn } from '@ecole/ui/lib/utils';
import { useCurrentUser } from '@/auth/use-auth';
import { canSee, SETTINGS_ITEMS } from './nav-items';

/** Paramètres : onglets des sous-pages autorisées (défilement horizontal sur mobile). */
export function SettingsLayout() {
  const { t } = useTranslation();
  const location = useLocation();
  const { data: user } = useCurrentUser();
  const nav = useRef<HTMLElement>(null);
  // Mobile : l'onglet actif reste visible en entier.
  useEffect(() => {
    nav.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [location.pathname]);
  if (!user) return null;
  const items = SETTINGS_ITEMS.filter((item) => canSee(user, item));
  const first = items[0];
  if (location.pathname.replace(/\/$/, '') === '/parametres' && first)
    return <Navigate to={first.to} replace />;

  return (
    <>
      <nav
        ref={nav}
        aria-label={t('nav.settings')}
        className="-mx-4 mb-6 overflow-x-auto px-4 lg:mx-0 lg:px-0"
      >
        <ul className="flex w-max gap-2 border-b pb-3 lg:w-full">
          {items.map(({ to, labelKey, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-11 items-center gap-2 rounded-lg px-3 text-[15px] font-medium whitespace-nowrap',
                    isActive
                      ? 'bg-primary-soft text-primary'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )
                }
              >
                <Icon className="size-5" aria-hidden="true" />
                {t(labelKey)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <Outlet />
    </>
  );
}
