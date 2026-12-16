import { lazy, Suspense } from 'react';
import { Outlet } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Skeleton } from '@ecole/ui/components/skeleton';
import { BackButton } from '@/components/back-button';
import { UserMenu } from '@/components/user-menu';
import { useCurrentUser } from '@/auth/use-auth';
import { useSyncRunner } from '@/features/students/use-sync-runner';
import { AppSidebar } from './app-sidebar';
import { MobileNav } from './mobile-nav';

// Dexie (base locale) n'est chargé qu'après le premier affichage.
const SyncStatus = lazy(() =>
  import('@/components/sync-status').then((m) => ({ default: m.SyncStatus })),
);

function PageSkeleton() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-8 w-1/3" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
    </div>
  );
}

/** Gabarit : menu latéral sur desktop (≥ 1024 px), en-tête compact + barre du bas sur mobile. */
export function AppLayout() {
  const { t } = useTranslation();
  const { data: user } = useCurrentUser();
  useSyncRunner(Boolean(user?.school));
  if (!user) return null; // RequireAuth garantit l'utilisateur

  return (
    <div className="min-h-dvh bg-background lg:pl-60 print:p-0">
      <div className="print:hidden">
        <AppSidebar user={user} />
      </div>

      <header className="print:hidden sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-surface/95 px-4 backdrop-blur lg:h-16 lg:px-8">
        <BackButton user={user} />
        <span className="min-w-0 flex-1 truncate font-semibold lg:hidden">
          {user.school?.name ?? t('app.name')}
        </span>
        <div className="hidden flex-1 lg:block" />
        <Suspense fallback={null}>
          <SyncStatus />
        </Suspense>
        <div className="lg:hidden">
          <UserMenu user={user} compact />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] px-4 pt-5 pb-28 lg:px-8 lg:pt-8 lg:pb-10 print:max-w-none print:p-0">
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>

      <div className="print:hidden">
        <MobileNav user={user} />
      </div>
    </div>
  );
}
