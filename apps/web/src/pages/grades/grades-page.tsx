import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ClipboardList, Eye } from 'lucide-react';
import { Badge } from '@ecole/ui/components/badge';
import { EmptyState, ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import { ClassSelect } from '@/features/students/class-select';
import { ProgressAlert } from '@/features/grades/progress-alert';
import { ProgressBadge } from '@/features/grades/progress-badge';
import { useGradeOptions, useGradeProgress } from '@/features/grades/use-grades';

/** Notes : choix de la classe puis de la matière (seulement celles autorisées). */
export default function GradesPage() {
  const { t } = useTranslation();
  const query = useGradeOptions();
  const progress = useGradeProgress();
  const status = (classroomId: string, subjectId: string) =>
    progress.data?.rows.find((r) => r.classroomId === classroomId && r.subjectId === subjectId);
  const [classId, setClassId] = useState('');
  // Grille utilisable hors ligne : page chargée d'avance.
  useEffect(() => {
    void import('./grade-sheet-page');
  }, []);

  const header = (
    <PageHeader
      title={t('nav.grades')}
      description={
        query.data?.yearLabel ? t('grades.description', { year: query.data.yearLabel }) : undefined
      }
    />
  );
  if (query.isPending)
    return (
      <>
        {header}
        <ListSkeleton />
      </>
    );
  if (!query.data)
    return (
      <>
        {header}
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      </>
    );
  const { classrooms } = query.data;
  if (classrooms.length === 0)
    return (
      <>
        {header}
        <ProgressAlert className="mb-4" />
        <EmptyState
          icon={ClipboardList}
          title={t('grades.emptyTitle')}
          text={t('grades.emptyText')}
        />
      </>
    );
  const classroom = classrooms.find((c) => c.id === classId) ?? classrooms[0]!;

  return (
    <>
      {header}
      <div className="grid grid-cols-1 gap-4">
        <ProgressAlert />
        {classrooms.length > 1 && (
          <div className="sm:max-w-xs">
            <ClassSelect
              label={t('student.class')}
              classrooms={classrooms.map((c) => ({ id: c.id, name: c.name, capacity: null }))}
              value={classroom.id}
              onChange={setClassId}
            />
          </div>
        )}
        <section className="grid grid-cols-1 gap-2" aria-labelledby="grades-subjects">
          <h2
            id="grades-subjects"
            className="text-[18px] leading-tight font-semibold lg:text-[20px]"
          >
            {t('grades.subjectsOf', { name: classroom.name })}
          </h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {classroom.subjects.map((s) => (
              <li key={s.id}>
                <Link
                  to={`/notes/${classroom.id}/${s.id}`}
                  className="flex min-h-14 items-center gap-3 rounded-xl border bg-surface p-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="min-w-0 flex-1 font-medium">{s.name}</span>
                  {(() => {
                    const row = status(classroom.id, s.id);
                    return row && <ProgressBadge row={row} />;
                  })()}
                  {!s.canEdit && (
                    <Badge variant="secondary">
                      <Eye aria-hidden="true" />
                      {t('grades.readOnly')}
                    </Badge>
                  )}
                  <ArrowRight
                    className="size-5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
