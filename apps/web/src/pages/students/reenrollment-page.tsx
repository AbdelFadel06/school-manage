import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { toast } from '@ecole/ui/components/sonner';
import { CircleCheck, Search, TriangleAlert } from 'lucide-react';
import {
  matchesStudent,
  suggestNextClass,
  type PreviousStudent,
  type ReenrollDecision,
  type ReenrollmentData,
} from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Badge } from '@ecole/ui/components/badge';
import { Button } from '@ecole/ui/components/button';
import { Checkbox } from '@ecole/ui/components/checkbox';
import { Input } from '@ecole/ui/components/input';
import { Label } from '@ecole/ui/components/label';
import { useCan } from '@/auth/use-auth';
import { ChoiceTiles } from '@/components/choice-tiles';
import { InfoDisclosure } from '@/components/info-disclosure';
import { EmptyState, ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import { ClassSelect } from '@/features/students/class-select';
import { saveReenrollmentsLocally } from '@/features/students/outbox';
import { usePendingReenrollments, useReenrollment } from '@/features/students/use-students';

type Source = ReenrollmentData['sources'][number];
interface Row {
  checked: boolean;
  decision: ReenrollDecision;
  classroomId: string;
}

/**
 * Réinscription des élèves de l'an dernier : toute une classe d'un coup, ou un élève
 * retrouvé par la recherche. La classe proposée est à vérifier.
 */
export default function ReenrollmentPage() {
  const { t } = useTranslation();
  const can = useCan();
  const [params] = useSearchParams();
  const only = params.get('eleve');
  const query = useReenrollment();
  const pending = usePendingReenrollments();
  const [sourceId, setSourceId] = useState('');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  // Liste et fiche ouvertes ensuite, même hors ligne.
  useEffect(() => {
    void import('./students-page');
    void import('./student-page');
  }, []);

  const data = query.data;
  const sent = new Set(pending.filter((p) => !p.entry.error).map((p) => p.payload.studentId));
  const rejected = new Map(
    pending.filter((p) => p.entry.error).map((p) => [p.payload.studentId, p]),
  );
  const sources = useMemo(
    () =>
      (data?.sources ?? [])
        .map((c) => ({ ...c, students: c.students.filter((s) => !sent.has(s.id)) }))
        .filter((c) => c.students.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sent` suit `pending`
    [data, pending],
  );
  const source =
    sources.find((c) => c.id === sourceId) ??
    (only ? sources.find((c) => c.students.some((s) => s.id === only)) : undefined) ??
    sources[0];
  const shown: Array<{ student: PreviousStudent; from: Source }> = search.trim()
    ? sources.flatMap((from) =>
        from.students
          .filter((s) => matchesStudent(s, search))
          .map((student) => ({ student, from })),
      )
    : (source?.students.map((student) => ({ student, from: source })) ?? []);

  const rowOf = (student: PreviousStudent, from: Source): Row => {
    const saved = rows[student.id];
    if (saved) return saved;
    const retry = rejected.get(student.id)?.payload;
    const decision: ReenrollDecision = retry?.repeating ? 'REPEATING' : 'PROMOTED';
    return {
      checked: only ? student.id === only : true,
      decision,
      classroomId:
        retry?.classroomId ??
        suggestNextClass(from, decision, data?.levels ?? [], data?.classrooms ?? []) ??
        '',
    };
  };
  const setRow = (student: PreviousStudent, from: Source, change: Partial<Row>) =>
    setRows((all) => ({ ...all, [student.id]: { ...rowOf(student, from), ...change } }));

  const classrooms = (data?.classrooms ?? []).map((c) => ({
    ...c,
    count: c.count + pending.filter((p) => !p.entry.error && p.payload.classroomId === c.id).length,
  }));
  const checked = shown.filter(({ student, from }) => rowOf(student, from).checked);
  const allChecked = shown.length > 0 && checked.length === shown.length;

  async function submit() {
    const missing = checked.some(({ student, from }) => !rowOf(student, from).classroomId);
    if (missing) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    try {
      await saveReenrollmentsLocally(
        checked.map(({ student, from }) => {
          const row = rowOf(student, from);
          return {
            studentId: student.id,
            classroomId: row.classroomId,
            repeating: row.decision === 'REPEATING',
            student,
          };
        }),
      );
      toast.success(
        t(navigator.onLine ? 'reenroll.saved' : 'reenroll.savedOffline', {
          count: checked.length,
        }),
      );
      setShowErrors(false);
    } finally {
      setSaving(false);
    }
  }

  const header = (
    <PageHeader
      title={t('reenroll.title')}
      description={
        data?.previousYearLabel && data.yearLabel
          ? t('reenroll.description', { from: data.previousYearLabel, to: data.yearLabel })
          : undefined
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
  if (!data)
    return (
      <>
        {header}
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      </>
    );
  if (!data.previousYearLabel || !data.yearLabel)
    return (
      <>
        {header}
        <Alert variant="info">
          <AlertDescription>{t('reenroll.noPrevious')}</AlertDescription>
        </Alert>
      </>
    );
  if (data.classrooms.length === 0)
    return (
      <>
        {header}
        <Alert variant="warning">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            {t('reenroll.noClass', { year: data.yearLabel })}
            {can('classes.manage') && (
              <Button size="sm" variant="outline" asChild>
                <Link to="/parametres/classes">{t('settings.classes')}</Link>
              </Button>
            )}
          </AlertDescription>
        </Alert>
      </>
    );
  if (sources.length === 0)
    return (
      <>
        {header}
        <EmptyState
          icon={CircleCheck}
          title={t('reenroll.doneTitle')}
          text={t('reenroll.doneText', { year: data.previousYearLabel })}
          action={
            <Button asChild>
              <Link to="/eleves">{t('reenroll.backToList')}</Link>
            </Button>
          }
        />
      </>
    );

  const toYear = t('reenroll.classIn', { year: data.yearLabel });
  return (
    <>
      {header}
      <div className="grid gap-4 pb-24">
        <InfoDisclosure summary={t('reenroll.helpTitle')}>
          <p>{t('reenroll.helpSuggest')}</p>
          <p>{t('reenroll.helpLeaving')}</p>
          <p>{t('reenroll.helpOffline')}</p>
        </InfoDisclosure>

        <div className="grid items-end gap-3 sm:grid-cols-2">
          <ClassSelect
            label={t('reenroll.classIn', { year: data.previousYearLabel })}
            classrooms={sources.map((c) => ({
              id: c.id,
              name: c.name,
              capacity: null,
              count: c.students.length,
            }))}
            value={source?.id ?? ''}
            onChange={(id) => {
              setSourceId(id);
              setSearch('');
              setShowErrors(false);
            }}
          />
          <div className="grid gap-1.5">
            <Label htmlFor="reenroll-search" className="text-[13px]">
              {t('reenroll.search')}
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="reenroll-search"
                type="search"
                value={search}
                placeholder={t('student.searchPlaceholder')}
                className="pl-10"
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {shown.length === 0 ? (
          <p className="text-muted-foreground">{t('student.noMatch')}</p>
        ) : (
          <>
            <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-[15px] font-medium">
              <Checkbox
                checked={allChecked}
                onCheckedChange={(v) =>
                  setRows((all) => {
                    const next = { ...all };
                    for (const { student, from } of shown)
                      next[student.id] = { ...rowOf(student, from), checked: v === true };
                    return next;
                  })
                }
              />
              {t('reenroll.checkAll', { count: shown.length })}
            </label>
            <ul className="grid gap-2">
              {shown.map(({ student, from }) => {
                const row = rowOf(student, from);
                const retry = rejected.get(student.id);
                const nameId = `reenroll-${student.id}`;
                return (
                  <li
                    key={student.id}
                    data-testid="reenroll-row"
                    className="grid gap-3 rounded-xl border bg-surface p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_16rem_14rem] lg:items-end"
                  >
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 self-center">
                      <Checkbox
                        aria-labelledby={nameId}
                        checked={row.checked}
                        onCheckedChange={(v) => setRow(student, from, { checked: v === true })}
                      />
                      <span className="grid min-w-0 gap-0.5">
                        <span id={nameId} className="truncate font-medium">
                          {student.lastName} {student.firstNames}
                        </span>
                        <span className="text-[13px] text-muted-foreground tabular-nums">
                          {student.matricule ?? t('student.noMatricule')}
                          {search.trim() && ` · ${from.name}`}
                        </span>
                        {retry && (
                          <span className="flex flex-wrap items-center gap-1">
                            <Badge variant="danger">
                              <TriangleAlert aria-hidden="true" />
                              {t('student.toFix')}
                            </Badge>
                            <span className="text-[13px] text-destructive">
                              {retry.entry.error}
                            </span>
                          </span>
                        )}
                      </span>
                    </label>
                    {row.checked && (
                      <>
                        <ChoiceTiles
                          legend={t('reenroll.decision')}
                          name={`decision-${student.id}`}
                          options={[
                            { value: 'PROMOTED', label: t('reenroll.promoted') },
                            { value: 'REPEATING', label: t('reenroll.repeating') },
                          ]}
                          value={row.decision}
                          onChange={(decision) =>
                            setRow(student, from, {
                              decision,
                              classroomId:
                                suggestNextClass(from, decision, data.levels, data.classrooms) ??
                                '',
                            })
                          }
                        />
                        <ClassSelect
                          label={toYear}
                          classrooms={classrooms}
                          value={row.classroomId}
                          onChange={(classroomId) => setRow(student, from, { classroomId })}
                          error={
                            showErrors && !row.classroomId ? t('student.classRequired') : undefined
                          }
                        />
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {/* Action principale toujours visible, au-dessus de la barre de navigation mobile */}
      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+57px)] z-20 border-t bg-surface/95 p-3 backdrop-blur lg:bottom-0 lg:left-60 print:hidden">
        <div className="mx-auto flex max-w-[1200px] items-center justify-end gap-3">
          {showErrors && (
            <p role="alert" className="text-[13px] font-medium text-destructive">
              {t('reenroll.missingClass')}
            </p>
          )}
          <Button
            className="w-full sm:w-auto"
            disabled={checked.length === 0 || saving}
            onClick={() => void submit()}
          >
            {t('reenroll.submit', { count: checked.length })}
          </Button>
        </div>
      </div>
    </>
  );
}
