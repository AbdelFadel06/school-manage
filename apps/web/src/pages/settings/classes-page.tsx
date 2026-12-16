import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { CloudOff } from 'lucide-react';
import { CYCLES, type Cycle, type Level } from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent } from '@ecole/ui/components/card';
import { toast } from '@ecole/ui/components/sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import { ClassDialog } from '@/features/classes/class-dialog';
import { CycleCard } from '@/features/classes/cycle-card';
import { useCopyClassrooms, useCurriculum, useSetCycle } from '@/features/classes/use-curriculum';
import { useOnline } from '@/hooks/use-online';
import { ApiError } from '@/lib/api-client';

/** Paramétrage › Classes et matières : cycles de l'école, classes de l'année, matières. */
export default function ClassesPage() {
  const { t } = useTranslation();
  const online = useOnline();
  const query = useCurriculum();
  const setCycle = useSetCycle();
  const copy = useCopyClassrooms();
  const [adding, setAdding] = useState<Level | null>(null);
  const [removing, setRemoving] = useState<Cycle | null>(null);
  const data = query.data;
  const onError = (error: unknown) =>
    toast.error(error instanceof ApiError ? error.message : t('common.loadError'));
  const isOn = (cycle: Cycle) => Boolean(data?.levels.some((l) => l.cycle === cycle));

  const change = (cycle: Cycle, on: boolean) =>
    setCycle.mutate(
      { cycle, on },
      {
        onSuccess: () =>
          toast.success(
            t(on ? 'classes.cycleAdded' : 'classes.cycleRemoved', {
              name: t(`classes.cycles.${cycle}`),
            }),
          ),
        onError,
        onSettled: () => setRemoving(null),
      },
    );

  return (
    <>
      <PageHeader
        title={t('settings.classes')}
        help={{
          summary: t('classes.helpTitle'),
          content: (
            <>
              <p>{t('classes.helpCycles')}</p>
              <p>{t('classes.helpClasses')}</p>
              <p>{t('classes.helpSubjects')}</p>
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
        <ListSkeleton />
      ) : data === undefined ? (
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="grid gap-4">
          {!data.yearLabel && (
            <Alert variant="warning">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                {t('classes.noYear')}
                <Button size="sm" variant="outline" asChild>
                  <Link to="/parametres/annee">{t('settings.year')}</Link>
                </Button>
              </AlertDescription>
            </Alert>
          )}
          <Card>
            <CardContent className="px-4 sm:px-6">
              <fieldset disabled={!online || setCycle.isPending}>
                <legend className="mb-3 text-[18px] leading-tight font-semibold lg:text-[20px]">
                  {t('classes.schoolCycles')}
                </legend>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {CYCLES.map((cycle) => (
                    <label
                      key={cycle}
                      className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border px-3 text-[15px] has-checked:border-primary has-checked:bg-primary-soft has-checked:font-medium has-disabled:cursor-not-allowed has-disabled:opacity-60 has-focus-visible:ring-2 has-focus-visible:ring-ring"
                    >
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-primary"
                        checked={
                          setCycle.isPending && setCycle.variables.cycle === cycle
                            ? setCycle.variables.on
                            : isOn(cycle)
                        }
                        onChange={(e) =>
                          e.target.checked ? change(cycle, true) : setRemoving(cycle)
                        }
                      />
                      {t(`classes.cycles.${cycle}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
            </CardContent>
          </Card>
          {data.copyFrom && (
            <Alert variant="info">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                {t('classes.copyText', { year: data.copyFrom })}
                <Button
                  size="sm"
                  disabled={!online || copy.isPending}
                  onClick={() =>
                    copy.mutate(undefined, {
                      onSuccess: () => toast.success(t('classes.copied')),
                      onError,
                    })
                  }
                >
                  {t('classes.copy')}
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {CYCLES.filter(isOn).map((cycle) => (
            <CycleCard
              key={cycle}
              cycle={cycle}
              data={data}
              disabled={!online || !data.yearLabel}
              onAdd={setAdding}
            />
          ))}
        </div>
      )}

      {adding && data && (
        <ClassDialog
          level={adding}
          takenNames={data.classrooms.map((c) => c.name)}
          onClose={() => setAdding(null)}
        />
      )}
      {removing && (
        <ConfirmDialog
          open
          title={t('classes.removeCycleTitle', { name: t(`classes.cycles.${removing}`) })}
          description={t('classes.removeCycleText')}
          confirmLabel={t('classes.remove')}
          destructive
          pending={setCycle.isPending}
          onConfirm={() => change(removing, false)}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  );
}
