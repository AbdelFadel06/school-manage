import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarCheck, ClipboardList, GraduationCap, Wallet } from 'lucide-react';

/** Gabarit des pages publiques (installation, connexion) : panneau de marque sur desktop. */
export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const features = [
    { icon: GraduationCap, label: t('authShell.students') },
    { icon: ClipboardList, label: t('authShell.grades') },
    { icon: Wallet, label: t('authShell.payments') },
    { icon: CalendarCheck, label: t('authShell.offline') },
  ];

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <div className="flex items-center gap-3 text-lg font-semibold">
          <span className="flex size-10 items-center justify-center rounded-lg bg-white/15">
            <GraduationCap className="size-6" aria-hidden="true" />
          </span>
          {t('app.name')}
        </div>
        <div className="grid gap-6">
          <p className="text-[28px] leading-tight font-semibold">{t('authShell.tagline')}</p>
          <ul className="grid gap-3">
            {features.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3 text-[15px] text-white/90">
                <Icon className="size-5" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[13px] text-white/70">{t('authShell.footer')}</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-8 sm:px-8">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
