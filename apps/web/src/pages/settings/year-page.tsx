import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarRange, CloudOff, Plus } from 'lucide-react';
import type { AcademicPeriod, AcademicYear } from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { toast } from '@ecole/ui/components/sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { LockWarning } from '@/features/grades/lock-warning';
import { EmptyState, ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import { useOnline } from '@/hooks/use-online';
import { useCan } from '@/auth/use-auth';
import { ApiError } from '@/lib/api-client';
import { UnlockDialog } from '@/features/academic-year/unlock-dialog';
import {
  useAcademicYears,
  useCreateYear,
  useLockPeriod,
} from '@/features/academic-year/use-academic-years';
import { YearCard } from '@/features/academic-year/year-card';
import { YearDialog } from '@/features/academic-year/year-dialog';
import { YearModeCard } from '@/features/academic-year/year-mode-card';

type Pending =
  | { kind: 'create' }
  | { kind: 'edit'; year: AcademicYear }
  | { kind: 'lock' | 'unlock'; year: AcademicYear; period: AcademicPeriod };

/** Paramétrage › Année scolaire : dates, trimestres ou semestres, verrouillage des périodes. */
export default function YearPage() {
  const { t } = useTranslation();
  const canSeeGrades = useCan()('grades.view.all');
  const online = useOnline();
  const query = useAcademicYears();
  const lock = useLockPeriod();
  const create = useCreateYear();
  const [pending, setPending] = useState<Pending | null>(null);
  const close = () => setPending(null);

  const confirm = async () => {
    try {
      if (pending?.kind === 'lock') {
        await lock.mutateAsync({ yearId: pending.year.id, periodId: pending.period.id });
        toast.success(t('year.lockedToast', { label: pending.period.label }));
      } else if (pending?.kind === 'create') {
        await create.mutateAsync();
        toast.success(t('year.createdToast', { label: nextLabel }));
      }
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t('common.loadError'));
    }
    close();
  };

  const nextLabel = query.data?.nextLabel;
  const years = query.data?.years ?? []; // de la plus récente à la plus ancienne
  const last = years[0];
  const createButton = (
    <Button disabled={!online} onClick={() => setPending({ kind: 'create' })}>
      <Plus aria-hidden="true" />
      {t('year.create', { label: nextLabel })}
    </Button>
  );

  return (
    <>
      <PageHeader
        title={t('settings.year')}
        // Seulement quand la dernière année est terminée.
        actions={last && nextLabel ? createButton : undefined}
        help={{
          summary: t('year.helpTitle'),
          content: (
            <>
              <p>{t('year.helpCurrent')}</p>
              <p>{t('year.helpLock')}</p>
            </>
          ),
        }}
      />
      {!online && (
        <Alert variant="warning" className="mb-4">
          <CloudOff aria-hidden="true" />
          <AlertDescription>{t('schoolSettings.offline')}</AlertDescription>
        </Alert>
      )}
      {query.isPending ? (
        <ListSkeleton rows={2} />
      ) : query.data === undefined ? (
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="grid gap-4">
          {!last && (
            <EmptyState
              icon={CalendarRange}
              title={t('year.emptyTitle')}
              text={t('year.emptyText')}
              action={createButton}
            />
          )}
          {years.map((year) => (
            <YearCard
              key={year.id}
              year={year}
              disabled={!online}
              onEdit={() => setPending({ kind: 'edit', year })}
              onLock={(period) => setPending({ kind: 'lock', year, period })}
              onUnlock={(period) => setPending({ kind: 'unlock', year, period })}
            />
          ))}
          <YearModeCard settings={query.data} disabled={!online} />
        </div>
      )}

      {pending?.kind === 'edit' && <YearDialog year={pending.year} onClose={close} />}
      {pending?.kind === 'create' && (
        <ConfirmDialog
          open
          title={t('year.createTitle', { label: nextLabel })}
          description={t('year.createText')}
          confirmLabel={t('year.create', { label: nextLabel })}
          pending={create.isPending}
          onConfirm={() => void confirm()}
          onCancel={close}
        />
      )}
      {pending?.kind === 'unlock' && (
        <UnlockDialog yearId={pending.year.id} period={pending.period} onClose={close} />
      )}
      {pending?.kind === 'lock' && (
        <ConfirmDialog
          open
          title={t('year.lockTitle', { label: pending.period.label })}
          description={t('year.lockText')}
          confirmLabel={t('year.lock')}
          pending={lock.isPending}
          onConfirm={() => void confirm()}
          onCancel={close}
        >
          {canSeeGrades && <LockWarning periodId={pending.period.id} />}
        </ConfirmDialog>
      )}
    </>
  );
}
