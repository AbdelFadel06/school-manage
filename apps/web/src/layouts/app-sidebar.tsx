import { NavLink } from 'react-router';
import { useTranslation } from 'react-i18next';
import { GraduationCap } from 'lucide-react';
import type { AuthUser } from '@ecole/shared';
import { cn } from '@ecole/ui/lib/utils';
import { UserMenu } from '@/components/user-menu';
import { navFor, type NavItem } from './nav-items';

function SidebarLink({ item }: { item: NavItem }) {
  const { t } = useTranslation();
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === '/' || item.to === '/plateforme'}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium transition-colors',
          isActive
            ? 'bg-primary-soft text-primary'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        )
      }
    >
      <Icon className="size-5" aria-hidden="true" />
      <span>{t(item.labelKey)}</span>
    </NavLink>
  );
}

/** Menu latéral desktop (240 px, fixe). */
export function AppSidebar({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const items = navFor(user);
  const main = items.filter((i) => i.group === 'main');
  const admin = items.filter((i) => i.group === 'admin');

  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r bg-surface lg:flex">
      <div className="flex h-16 items-center gap-3 border-b px-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <GraduationCap className="size-5" aria-hidden="true" />
        </span>
        <span className="line-clamp-2 text-[15px] leading-tight font-semibold">
          {user.school?.name ?? t('app.name')}
        </span>
      </div>

      <nav aria-label={t('nav.main')} className="flex flex-1 flex-col gap-6 overflow-y-auto p-3">
        <div className="grid gap-1">
          {main.map((item) => (
            <SidebarLink key={item.to} item={item} />
          ))}
        </div>
        {admin.length > 0 && (
          <div className="grid gap-1">
            <p className="px-3 pb-1 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">
              {t('nav.adminGroup')}
            </p>
            {admin.map((item) => (
              <SidebarLink key={item.to} item={item} />
            ))}
          </div>
        )}
      </nav>

      <div className="border-t p-2">
        <UserMenu user={user} />
      </div>
    </aside>
  );
}
