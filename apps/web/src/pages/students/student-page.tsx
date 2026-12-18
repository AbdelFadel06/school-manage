import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Pencil, Phone, RotateCcw } from 'lucide-react';
import { formatBeninPhone, formatDate, type StudentDetail } from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Badge } from '@ecole/ui/components/badge';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent } from '@ecole/ui/components/card';
import { useCan } from '@/auth/use-auth';
import { ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import { StudentBadges } from '@/features/students/student-badges';
import { StudentPhoto } from '@/features/students/student-photo';
import {
  detailFromForm,
  usePendingReenrollments,
  usePendingStudents,
  useStudentDetail,
  useStudentList,
} from '@/features/students/use-students';

/** Fiche élève : identité, scolarité, parents, santé. */
export default function StudentPage() {
  const { t } = useTranslation();
  const can = useCan();
  const { id = '' } = useParams();
  const pending = usePendingStudents().find((p) => p.form.id === id);
  const reenrolled = usePendingReenrollments().find((p) => p.payload.studentId === id);
  const query = useStudentDetail(id);
  const list = useStudentList();

  if (query.isPending && !pending) return <ListSkeleton />;
  const className = (cid: string) => list.data?.classrooms.find((c) => c.id === cid)?.name ?? '';
  // En attente d'envoi : la saisie du téléphone prime.
  const s: StudentDetail | undefined = pending
    ? detailFromForm(pending.form, className(pending.form.classroomId), query.data)
    : query.data;
  if (!s) return <ListError error={query.error} onRetry={() => void query.refetch()} />;

  const row = (label: string, value: string | null) => (
    <div className="grid gap-0.5 sm:grid-cols-[12rem_1fr] sm:gap-4">
      <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value || '—'}</dd>
    </div>
  );
  // Réinscription pas encore envoyée : affichée comme faite.
  const e =
    s.enrollment ??
    (reenrolled && !reenrolled.entry.error
      ? {
          classroomId: reenrolled.payload.classroomId,
          classroomName: className(reenrolled.payload.classroomId),
          type: 'RETURNING' as const,
          repeating: reenrolled.payload.repeating,
          enrolledOn: '',
        }
      : null);
  const badgeEntry = pending?.entry ?? (s.enrollment ? null : (reenrolled?.entry ?? null));

  return (
    <>
      <PageHeader
        title={`${s.lastName} ${s.firstNames}`}
        actions={
          can('students.edit', 'students.contacts') && (
            <Button variant="outline" asChild>
              <Link to={`/eleves/${s.id}/modifier`}>
                <Pencil aria-hidden="true" />
                {pending?.entry.error ? t('student.fix') : t('common.edit')}
              </Link>
            </Button>
          )
        }
      />
      <div className="mb-4">
        <StudentPhoto
          studentId={s.id}
          photoUrl={s.photoUrl}
          lastName={s.lastName}
          firstNames={s.firstNames}
          canEdit={can('students.edit')}
        />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="tabular-nums">
          {s.matricule ?? t('student.matriculeLater')}
        </Badge>
        {e && <Badge variant="secondary">{e.classroomName}</Badge>}
        <StudentBadges
          type={e?.type ?? 'NEW'}
          repeating={e?.repeating ?? false}
          pending={badgeEntry}
        />
      </div>
      {!e && s.lastEnrollment && (
        <Alert variant="info" className="mb-4">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            {t('reenroll.notThisYear', {
              year: list.data?.yearLabel ?? '',
              last: s.lastEnrollment.yearLabel,
              classroom: s.lastEnrollment.classroomName,
            })}
            {can('students.edit') && (
              <Button size="sm" variant="outline" asChild>
                <Link to={`/eleves/reinscription?eleve=${s.id}`}>
                  <RotateCcw aria-hidden="true" />
                  {t('reenroll.one')}
                </Link>
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}
      {pending?.entry.error && (
        <Alert variant="danger" className="mb-4">
          <AlertDescription>
            {t('student.rejected', { message: pending.entry.error })}
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="grid gap-4 px-4 sm:px-6">
            <h2 className="text-[18px] leading-tight font-semibold lg:text-[20px]">
              {t('student.identity')}
            </h2>
            <dl className="grid gap-3">
              {row(t('student.sex'), t(`student.sexes.${s.sex}`))}
              {row(t('student.birthDate'), s.birthDate ? formatDate(s.birthDate) : null)}
              {row(t('student.birthPlace'), s.birthPlace)}
              {row(t('student.nationality'), s.nationality)}
              {row(t('student.npi'), s.npi)}
              {row(t('student.previousSchool'), s.previousSchool)}
              {e?.enrolledOn && row(t('student.enrolledOn'), formatDate(e.enrolledOn))}
            </dl>
          </CardContent>
        </Card>
        {s.canSeeContacts && (
          <Card>
            <CardContent className="grid gap-4 px-4 sm:px-6">
              <h2 className="text-[18px] leading-tight font-semibold lg:text-[20px]">
                {t('student.contacts')}
              </h2>
              <ul className="grid gap-2">
                {s.guardians.map((g, i) => (
                  <li key={g.id} className="flex items-center gap-3 rounded-lg border p-3">
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="font-medium">{g.fullName}</span>
                      <span className="text-[13px] text-muted-foreground">
                        {t(`student.relationships.${g.relationship}`)}
                        {i === 0 && ` · ${t('student.smsContact')}`}
                      </span>
                    </span>
                    <Button variant="outline" asChild>
                      <a
                        href={`tel:${g.phone}`}
                        aria-label={t('student.call', { name: g.fullName })}
                      >
                        <Phone aria-hidden="true" />
                        <span className="tabular-nums">{formatBeninPhone(g.phone)}</span>
                      </a>
                    </Button>
                  </li>
                ))}
              </ul>
              <dl className="grid gap-3 border-t pt-4">
                {row(t('student.medicalNotes'), s.medicalNotes)}
              </dl>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
