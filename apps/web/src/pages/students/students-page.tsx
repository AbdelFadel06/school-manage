import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  FileUp,
  GraduationCap,
  Printer,
  RotateCcw,
  Search,
  UserPlus,
} from 'lucide-react';
import { compareStudents, formatDate, matchesStudent } from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { Card } from '@ecole/ui/components/card';
import { Input } from '@ecole/ui/components/input';
import { Label } from '@ecole/ui/components/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@ecole/ui/components/table';
import { useCurrentUser, useCan } from '@/auth/use-auth';
import { EmptyState, ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import { ClassSelect } from '@/features/students/class-select';
import { StudentBadges } from '@/features/students/student-badges';
import { queryClient } from '@/app/query-client';
import {
  fetchReenrollment,
  mergePending,
  REENROLLMENT_KEY,
  usePendingReenrollments,
  usePendingStudents,
  useStudentList,
} from '@/features/students/use-students';

/** Élèves de l'année : recherche, filtre par classe, liste de classe imprimable. */
export default function StudentsPage() {
  const { t } = useTranslation();
  const can = useCan();
  const { data: user } = useCurrentUser();
  const query = useStudentList();
  // Inscription et fiche utilisables hors ligne : pages chargées d'avance.
  useEffect(() => {
    void import('./student-form-page');
    void import('./student-page');
  }, []);
  const pending = usePendingStudents();
  const reenrolled = usePendingReenrollments();
  const [search, setSearch] = useState('');
  const [classId, setClassId] = useState('');
  const canEdit = can('students.edit', 'students.contacts');

  const data = query.data;
  const all = useMemo(
    () => (data ? mergePending(data, pending, reenrolled).sort(compareStudents) : []),
    [data, pending, reenrolled],
  );
  const canReenroll = can('students.edit');
  const toReenroll = Math.max(
    0,
    (data?.toReenroll ?? 0) - reenrolled.filter((r) => !r.entry.error).length,
  );
  // Réinscription utilisable hors ligne : page et données chargées d'avance.
  useEffect(() => {
    if (!canReenroll || !data?.toReenroll) return;
    void import('./reenrollment-page');
    void queryClient.prefetchQuery({ queryKey: REENROLLMENT_KEY, queryFn: fetchReenrollment });
  }, [canReenroll, data?.toReenroll]);
  const className = (id: string) => data?.classrooms.find((c) => c.id === id)?.name ?? '';
  const shown = all.filter(
    (s) => (!classId || s.classroomId === classId) && matchesStudent(s, search),
  );
  const classrooms = (data?.classrooms ?? []).map((c) => ({
    ...c,
    count: all.filter((s) => s.classroomId === c.id).length,
  }));
  const canImport = can('students.import', 'students.contacts');
  const ready = Boolean(data?.yearLabel) && classrooms.length > 0;
  const importButton = canImport && ready && (
    <Button asChild variant="outline">
      <Link to="/eleves/import">
        <FileUp aria-hidden="true" />
        {t('import.short')}
      </Link>
    </Button>
  );
  const newButton = (importButton || (canEdit && ready)) && (
    <>
      {importButton}
      {canEdit && ready && (
        <Button asChild className="hidden lg:inline-flex">
          <Link to="/eleves/nouveau">
            <UserPlus aria-hidden="true" />
            {t('student.enroll')}
          </Link>
        </Button>
      )}
    </>
  );

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={t('nav.students')}
          description={
            data?.yearLabel
              ? t('student.summary', { year: data.yearLabel, count: all.length })
              : undefined
          }
          actions={newButton}
        />
      </div>
      {canReenroll && toReenroll > 0 && classrooms.length > 0 && (
        <Link
          to="/eleves/reinscription"
          className="mb-4 flex min-h-14 items-center gap-3 rounded-xl border border-primary/30 bg-primary-soft p-3 font-medium text-primary outline-none hover:bg-primary-soft/70 focus-visible:ring-2 focus-visible:ring-ring print:hidden"
        >
          <RotateCcw className="size-5 shrink-0" aria-hidden="true" />
          <span className="flex-1">{t('reenroll.banner', { count: toReenroll })}</span>
          <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
        </Link>
      )}
      {query.isPending ? (
        <ListSkeleton />
      ) : !data ? (
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      ) : !data.yearLabel || classrooms.length === 0 ? (
        <Alert variant="warning">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            {data.yearLabel ? t('student.noClass') : t('student.noYear')}
            {can('classes.manage') && (
              <Button size="sm" variant="outline" asChild>
                <Link to={data.yearLabel ? '/parametres/classes' : '/parametres/annee'}>
                  {data.yearLabel ? t('settings.classes') : t('settings.year')}
                </Link>
              </Button>
            )}
          </AlertDescription>
        </Alert>
      ) : all.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title={t('student.emptyTitle')}
          text={t('student.emptyText')}
          action={
            canEdit && (
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild>
                  <Link to="/eleves/nouveau">{t('student.enroll')}</Link>
                </Button>
                {canImport && (
                  <Button asChild variant="outline">
                    <Link to="/eleves/import">
                      <FileUp aria-hidden="true" />
                      {t('import.fromFile')}
                    </Link>
                  </Button>
                )}
              </div>
            )
          }
        />
      ) : (
        <div className="grid gap-4 print:hidden">
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_16rem_auto]">
            <div className="grid gap-1.5">
              <Label htmlFor="student-search" className="text-[13px]">
                {t('student.search')}
              </Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="student-search"
                  type="search"
                  value={search}
                  placeholder={t('student.searchPlaceholder')}
                  className="pl-10"
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            <ClassSelect
              label={t('student.class')}
              allLabel={t('student.allClasses')}
              classrooms={classrooms}
              value={classId}
              onChange={setClassId}
            />
            {/* Liste de classe : une seule classe, papier A4 */}
            <Button
              variant="outline"
              disabled={!classId}
              onClick={() => window.print()}
              title={classId ? undefined : t('student.printHint')}
            >
              <Printer aria-hidden="true" />
              {t('student.print')}
            </Button>
          </div>

          {shown.length === 0 && <p className="text-muted-foreground">{t('student.noMatch')}</p>}

          {/* Mobile : cartes */}
          <ul className="grid gap-2 md:hidden">
            {shown.map((s) => (
              <li key={s.id}>
                <Link
                  to={`/eleves/${s.id}`}
                  className="flex min-h-16 items-center gap-3 rounded-xl border bg-surface p-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className="truncate font-medium">
                      {s.lastName} {s.firstNames}
                    </span>
                    <span className="text-[13px] text-muted-foreground tabular-nums">
                      {className(s.classroomId)} · {s.matricule ?? t('student.noMatricule')}
                    </span>
                    <span className="flex flex-wrap gap-1">
                      <StudentBadges type={s.type} repeating={s.repeating} pending={s.pending} />
                    </span>
                  </span>
                  <ArrowRight
                    className="size-5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop : tableau */}
          {shown.length > 0 && (
            <Card className="hidden overflow-hidden py-0 md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('student.name')}</TableHead>
                    <TableHead>{t('student.matricule')}</TableHead>
                    <TableHead>{t('student.class')}</TableHead>
                    <TableHead>{t('student.status')}</TableHead>
                    <TableHead className="w-12">
                      <span className="sr-only">{t('common.view')}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((s) => (
                    <TableRow key={s.id} className="relative">
                      <TableCell className="font-medium">
                        <Link
                          to={`/eleves/${s.id}`}
                          className="outline-none after:absolute after:inset-0 focus-visible:underline"
                        >
                          {s.lastName} {s.firstNames}
                        </Link>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {s.matricule ?? t('student.noMatricule')}
                      </TableCell>
                      <TableCell>{className(s.classroomId)}</TableCell>
                      <TableCell>
                        <span className="flex flex-wrap gap-1">
                          <StudentBadges
                            type={s.type}
                            repeating={s.repeating}
                            pending={s.pending}
                          />
                        </span>
                      </TableCell>
                      <TableCell>
                        <ArrowRight className="size-5 text-muted-foreground" aria-hidden="true" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      )}

      {canEdit && data?.yearLabel && classrooms.length > 0 && (
        <Button
          asChild
          size="icon"
          className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-20 size-14 rounded-full shadow-md lg:hidden print:hidden"
        >
          <Link to="/eleves/nouveau" aria-label={t('student.enroll')}>
            <UserPlus className="size-6" aria-hidden="true" />
          </Link>
        </Button>
      )}

      {/* Liste de classe imprimée (A4, noir et blanc) */}
      {data && classId && (
        <section className="hidden text-[11pt] text-black print:block">
          <h1 className="text-[14pt] font-semibold">{user?.school?.name}</h1>
          <p className="mb-3">
            {t('student.printTitle', { name: className(classId), year: data.yearLabel })}
          </p>
          <table className="w-full border-collapse [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:px-2 [&_th]:py-1 [&_th]:text-left">
            <thead>
              <tr>
                <th>{t('student.number')}</th>
                <th>{t('student.matricule')}</th>
                <th>{t('student.name')}</th>
                <th>{t('student.sex')}</th>
                <th>{t('student.birthDate')}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {all
                .filter((s) => s.classroomId === classId)
                .map((s, i) => (
                  <tr key={s.id}>
                    <td>{i + 1}</td>
                    <td>{s.matricule ?? ''}</td>
                    <td>
                      {s.lastName} {s.firstNames}
                    </td>
                    <td>{s.sex}</td>
                    <td>{s.birthDate ? formatDate(s.birthDate) : ''}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
