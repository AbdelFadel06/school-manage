import { useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Ellipsis } from 'lucide-react';
import type { AuthUser } from '@ecole/shared';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@ecole/ui/components/sheet';
import { cn } from '@ecole/ui/lib/utils';
import { splitMobileNav } from './nav-items';

const itemClass = (active: boolean) =>
  cn(
    'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[12px] font-medium',
    active ? 'text-primary' : 'text-muted-foreground',
  );

/** Barre de navigation du bas (mobile) : 4 entrées + « Plus » si nécessaire. */
export function MobileNav({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const { bar, more } = splitMobileNav(user);
  const moreActive = more.some((item) => location.pathname.startsWith(item.to));

  return (
    <nav
      aria-label={t('nav.main')}
      className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {bar.map(({ to, labelKey, shortLabelKey, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/' || to === '/plateforme'}
          className={({ isActive }) => itemClass(isActive)}
        >
          <Icon className="size-6" aria-hidden="true" />
          <span>{t(shortLabelKey ?? labelKey)}</span>
        </NavLink>
      ))}

      {more.length > 0 && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger className={itemClass(moreActive)}>
            <Ellipsis className="size-6" aria-hidden="true" />
            <span>{t('nav.more')}</span>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="rounded-t-xl pb-[calc(env(safe-area-inset-bottom)+16px)]"
          >
            <SheetHeader>
              <SheetTitle>{t('nav.more')}</SheetTitle>
              <SheetDescription className="sr-only">{t('nav.moreDescription')}</SheetDescription>
            </SheetHeader>
            <div className="grid grid-cols-3 gap-2 px-4">
              {more.map(({ to, labelKey, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-xl border text-[13px] font-medium',
                      isActive ? 'border-primary bg-primary-soft text-primary' : 'text-foreground',
                    )
                  }
                >
                  <Icon className="size-6" aria-hidden="true" />
                  {t(labelKey)}
                </NavLink>
              ))}
            </div>
          </SheetContent>
        </Sheet>
      )}
    </nav>
  );
}
