import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Plus } from 'lucide-react';
import type { Classroom, Curriculum, Cycle, Level } from '@ecole/shared';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent } from '@ecole/ui/components/card';

const rowClass =
  'flex min-h-11 items-center gap-2 rounded-lg border px-3 text-[15px] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring';

/** Un cycle : ses niveaux, leurs classes, leurs matières. */
export function CycleCard({
  cycle,
  data,
  disabled,
  onAdd,
}: {
  cycle: Cycle;
  data: Curriculum;
  /** Hors ligne, ou aucune année ouverte. */
  disabled: boolean;
  onAdd: (level: Level) => void;
}) {
  const { t } = useTranslation();
  const code = (id: string) => data.series.find((s) => s.id === id)?.code ?? '';

  /** Programmes d'un niveau : un seul, ou un par série utilisée au 2nd cycle. */
  const programs = (level: Level, classes: Classroom[]) => {
    const own = data.programs.filter((p) => p.levelId === level.id);
    const seriesIds =
      level.cycle === 'SECONDAIRE_2'
        ? [...new Set([...own, ...classes].flatMap((x) => x.seriesId ?? []))]
        : [null];
    return seriesIds.map((seriesId) => ({
      seriesId,
      count: own.find((p) => p.seriesId === seriesId)?.subjects.length ?? 0,
    }));
  };

  return (
    <Card>
      <CardContent className="grid gap-4 px-4 sm:px-6">
        <h2 className="text-[18px] leading-tight font-semibold lg:text-[20px]">
          {t(`classes.cycles.${cycle}`)}
        </h2>
        <ul className="divide-y rounded-lg border">
          {data.levels
            .filter((l) => l.cycle === cycle)
            .map((level) => {
              const classes = data.classrooms.filter((c) => c.levelId === level.id);
              return (
                <li key={level.id} className="grid gap-3 p-3 sm:p-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-semibold">{level.name}</h3>
                    <Button
                      variant="outline"
                      disabled={disabled}
                      aria-label={t('classes.addTo', { level: level.name })}
                      onClick={() => onAdd(level)}
                    >
                      <Plus aria-hidden="true" />
                      {t('classes.addShort')}
                    </Button>
                  </div>
                  {classes.length > 0 && (
                    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {classes.map((c) => (
                        <li key={c.id}>
                          <Link to={`/parametres/classes/${c.id}`} className={rowClass}>
                            <span className="font-medium">{c.name}</span>
                            <span className="flex-1 text-[13px] text-muted-foreground">
                              {t('classes.students', { count: c.studentCount })}
                            </span>
                            <ArrowRight
                              className="size-5 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {programs(level, classes).map(({ seriesId, count }) => (
                    <Link
                      key={seriesId ?? ''}
                      to={`/parametres/classes/matieres/${level.id}${seriesId ? `/${seriesId}` : ''}`}
                      className="flex min-h-11 items-center gap-2 rounded-lg text-[14px] font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span>
                        {seriesId
                          ? t('classes.programSeries', { series: code(seriesId) })
                          : t('classes.program')}
                      </span>
                      <span className="text-[13px] font-normal text-muted-foreground">
                        {t('classes.subjectCount', { count })}
                      </span>
                      <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                    </Link>
                  ))}
                </li>
              );
            })}
        </ul>
      </CardContent>
    </Card>
  );
}
