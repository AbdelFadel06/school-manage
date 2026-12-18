import { Navigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { CalendarX, GraduationCap, HandCoins, Wallet } from 'lucide-react';
import { formatAmount, formatDate } from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { useCurrentUser } from '@/auth/use-auth';
import { DASHBOARD_PERMISSIONS, homePathFor } from '@/layouts/nav-items';
import { PageHeader } from '@/components/page-header';
import { KpiCard } from '@/components/kpi-card';
import { SetupChecklist } from '@/features/dashboard/setup-checklist';
import { useDashboardSummary } from '@/features/dashboard/use-dashboard';
import { ProgressAlert } from '@/features/grades/progress-alert';

/** Tableau de bord : effectif, encaissé, reste à encaisser, absences du jour. */
export default function HomePage() {
  const { t } = useTranslation();
  const { data: user } = useCurrentUser();
  const canSeeDashboard = Boolean(
    user?.permissions.some((p) => (DASHBOARD_PERMISSIONS as string[]).includes(p)),
  );
  const summary = useDashboardSummary(canSeeDashboard);

  // Sans tableau de bord (ex. enseignant) : première page accessible, comme ses notes.
  if (user && !canSeeDashboard) {
    const home = homePathFor(user);
    if (home !== '/') return <Navigate to={home} replace />;
  }

  const data = summary.data;
  const finance = Boolean(user?.permissions.includes('dashboard.finance'));
  const pedagogy = Boolean(
    user?.permissions.some((p) => p === 'dashboard.pedagogy' || p === 'attendance.view'),
  );
  const loading = summary.isPending;
  const firstName = user?.fullName.split(' ').at(-1) ?? '';

  return (
    <>
      <PageHeader
        title={t('dashboard.greeting', { name: firstName })}
        description={t('dashboard.today', { date: formatDate(new Date()) })}
      />

      {summary.isError && (
        <Alert variant="danger" className="mb-6">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            {t('common.loadError')}
            <Button size="sm" variant="outline" onClick={() => void summary.refetch()}>
              {t('common.retry')}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <section
        aria-label={t('dashboard.kpis')}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
      >
        <KpiCard
          label={t('dashboard.students')}
          value={data ? String(data.studentCount) : '—'}
          hint={t('dashboard.studentsHint')}
          icon={GraduationCap}
          loading={loading}
        />
        {finance && (
          <>
            <KpiCard
              label={t('dashboard.collected')}
              value={data?.collectedTotal != null ? formatAmount(data.collectedTotal) : '—'}
              unit={data?.collectedTotal != null ? 'FCFA' : undefined}
              hint={t('dashboard.collectedHint')}
              icon={Wallet}
              tone="success"
              loading={loading}
            />
            <KpiCard
              label={t('dashboard.outstanding')}
              value={data?.outstandingTotal != null ? formatAmount(data.outstandingTotal) : '—'}
              unit={data?.outstandingTotal != null ? 'FCFA' : undefined}
              hint={
                data?.outstandingTotal == null
                  ? t('dashboard.outstandingPending')
                  : t('dashboard.outstandingHint')
              }
              icon={HandCoins}
              tone="warning"
              loading={loading}
            />
          </>
        )}
        {pedagogy && (
          <KpiCard
            label={t('dashboard.absences')}
            value={data?.absencesToday != null ? String(data.absencesToday) : '—'}
            hint={t('dashboard.absencesHint')}
            icon={CalendarX}
            tone="danger"
            loading={loading}
          />
        )}
      </section>

      {user?.permissions.includes('grades.view.assigned') && (
        <div className="mt-6 max-w-2xl">
          <ProgressAlert />
        </div>
      )}

      {data?.setup && (
        <div className="mt-6 max-w-2xl">
          <SetupChecklist setup={data.setup} />
        </div>
      )}
    </>
  );
}
