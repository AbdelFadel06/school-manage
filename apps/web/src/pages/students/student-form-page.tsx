import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  DEFAULT_NATIONALITY,
  formatBeninPhone,
  studentFormSchema,
  todayIsoDate,
  uuidv7,
  type StudentDetail,
  type StudentForm,
  type StudentFormInput,
  type StudentList,
} from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent } from '@ecole/ui/components/card';
import { toast } from '@ecole/ui/components/sonner';
import { TextField } from '@ecole/ui/components/text-field';
import { ChoiceTiles } from '@/components/choice-tiles';
import { DateField } from '@/components/date-field';
import { ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import { ClassSelect } from '@/features/students/class-select';
import { GuardianFields } from '@/features/students/guardian-fields';
import { saveStudentLocally } from '@/features/students/outbox';
import {
  usePendingStudents,
  useStudentDetail,
  useStudentList,
  type PendingStudent,
} from '@/features/students/use-students';
import type { OutboxEntry } from '@/db/db';

/** Inscription d'un élève (/eleves/nouveau) ou modification de sa fiche (/eleves/:id/modifier). */
export default function StudentFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const list = useStudentList();
  // La fiche et la liste s'ouvrent après l'enregistrement, même sans réseau : sa page est chargée d'avance.
  useEffect(() => {
    void import('./student-page');
    void import('./students-page');
  }, []);
  const pending = usePendingStudents().find((p) => p.form.id === id);
  const detail = useStudentDetail(id ?? '', Boolean(id));

  if (list.isPending || (id && detail.isPending && !pending)) return <ListSkeleton />;
  if (!list.data) return <ListError error={list.error} onRetry={() => void list.refetch()} />;
  if (id && !pending && !detail.data)
    return <ListError error={detail.error} onRetry={() => void detail.refetch()} />;
  return (
    <StudentFormBody
      key={id ?? 'new'}
      list={list.data}
      detail={detail.data}
      pending={pending}
      title={id ? t('student.editTitle') : t('student.enrollTitle')}
    />
  );
}

const blank = (): StudentFormInput => ({
  id: uuidv7(),
  lastName: '',
  firstNames: '',
  sex: undefined as unknown as 'M', // à choisir : refusé tant qu'il est vide
  birthDate: '',
  birthPlace: '',
  nationality: DEFAULT_NATIONALITY,
  npi: '',
  previousSchool: '',
  medicalNotes: '',
  classroomId: '',
  repeating: false,
  guardians: [{ id: uuidv7(), relationship: 'FATHER', fullName: '', phone: '' }],
});

const fromDetail = (d: StudentDetail): StudentFormInput => ({
  id: d.id,
  lastName: d.lastName,
  firstNames: d.firstNames,
  sex: d.sex,
  birthDate: d.birthDate ?? '',
  birthPlace: d.birthPlace ?? '',
  nationality: d.nationality,
  npi: d.npi ?? '',
  previousSchool: d.previousSchool ?? '',
  medicalNotes: d.medicalNotes ?? '',
  classroomId: d.enrollment?.classroomId ?? '',
  repeating: d.enrollment?.repeating ?? false,
  guardians: d.guardians.map((g) => ({ ...g, phone: formatBeninPhone(g.phone) })),
});

function StudentFormBody({
  list,
  detail,
  pending,
  title,
}: {
  list: StudentList;
  detail?: StudentDetail;
  pending?: PendingStudent;
  title: string;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const rejected: OutboxEntry | undefined = pending?.entry.error ? pending.entry : undefined;
  const isNew = !detail;

  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<StudentFormInput, unknown, StudentForm>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: pending?.form ?? (detail ? fromDetail(detail) : blank()),
  });

  // Fiche refusée par le serveur : erreurs affichées sous les champs concernés.
  useEffect(() => {
    for (const [field, message] of Object.entries(rejected?.errors ?? {}))
      setError(field as keyof StudentFormInput, { message });
  }, [rejected, setError]);

  const onSubmit = handleSubmit(async (form) => {
    setSaving(true);
    await saveStudentLocally(form, {
      operation: isNew ? 'create' : 'update',
      version: detail?.version ?? 0,
    });
    toast.success(navigator.onLine ? t('student.saved') : t('student.savedOffline'));
    void navigate(`/eleves/${form.id}`, { replace: true });
  });

  const counts = (id: string) => list.students.filter((s) => s.classroomId === id).length;

  return (
    <>
      <PageHeader
        title={title}
        help={{
          summary: t('student.formHelpTitle'),
          content: (
            <>
              <p>{t('student.formHelpOffline')}</p>
              <p>{t('student.formHelpMatricule')}</p>
              <p>{t('student.formHelpContacts')}</p>
            </>
          ),
        }}
      />
      {rejected && (
        <Alert variant="danger" className="mb-4">
          <AlertDescription>{t('student.rejected', { message: rejected.error })}</AlertDescription>
        </Alert>
      )}
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <Card>
          <CardContent className="grid gap-4 px-4 sm:px-6">
            <h2 className="text-[18px] leading-tight font-semibold lg:text-[20px]">
              {t('student.identity')}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label={t('student.lastName')}
                autoComplete="off"
                className="[&_input]:uppercase"
                error={errors.lastName?.message}
                {...register('lastName')}
              />
              <TextField
                label={t('student.firstNames')}
                autoComplete="off"
                error={errors.firstNames?.message}
                {...register('firstNames')}
              />
            </div>
            <Controller
              control={control}
              name="sex"
              render={({ field, fieldState }) => (
                <div className="grid gap-1.5">
                  <ChoiceTiles
                    legend={t('student.sex')}
                    name={field.name}
                    options={[
                      { value: 'M', label: t('student.sexes.M') },
                      { value: 'F', label: t('student.sexes.F') },
                    ]}
                    value={field.value}
                    onChange={field.onChange}
                  />
                  {fieldState.error && (
                    <p role="alert" className="text-[13px] font-medium text-destructive">
                      {fieldState.error.message}
                    </p>
                  )}
                </div>
              )}
            />
            <div className="grid grid-cols-2 gap-3">
              <Controller
                control={control}
                name="birthDate"
                render={({ field: { ref, ...field }, fieldState }) => (
                  <DateField
                    {...field}
                    inputRef={ref}
                    label={t('student.birthDate')}
                    min="1990-01-01"
                    max={todayIsoDate()}
                    error={fieldState.error?.message}
                  />
                )}
              />
              <TextField
                label={t('student.birthPlace')}
                autoComplete="off"
                placeholder={t('student.birthPlaceHint')}
                error={errors.birthPlace?.message}
                {...register('birthPlace')}
              />
              <TextField
                label={t('student.nationality')}
                autoComplete="off"
                error={errors.nationality?.message}
                {...register('nationality')}
              />
              <TextField
                label={t('student.npi')}
                inputMode="numeric"
                autoComplete="off"
                placeholder={t('student.optional')}
                error={errors.npi?.message}
                {...register('npi')}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="grid gap-4 px-4 sm:px-6">
            <h2 className="text-[18px] leading-tight font-semibold lg:text-[20px]">
              {t('student.schooling', { year: list.yearLabel })}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Controller
                control={control}
                name="classroomId"
                render={({ field, fieldState }) => (
                  <ClassSelect
                    label={t('student.class')}
                    triggerRef={field.ref}
                    classrooms={list.classrooms.map((c) => ({ ...c, count: counts(c.id) }))}
                    value={field.value}
                    onChange={field.onChange}
                    error={fieldState.error && t('student.classRequired')}
                  />
                )}
              />
              {isNew ? (
                <TextField
                  label={t('student.previousSchool')}
                  autoComplete="off"
                  placeholder={t('student.optional')}
                  error={errors.previousSchool?.message}
                  {...register('previousSchool')}
                />
              ) : (
                <div />
              )}
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
              <input type="checkbox" className="size-5 accent-primary" {...register('repeating')} />
              {t('student.repeatingLabel')}
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="grid gap-4 px-4 sm:px-6">
            <h2 className="text-[18px] leading-tight font-semibold lg:text-[20px]">
              {t('student.contacts')}
            </h2>
            <GuardianFields control={control} register={register} errors={errors} />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="grid gap-4 px-4 sm:px-6">
            <TextField
              label={t('student.medicalNotes')}
              autoComplete="off"
              placeholder={t('student.medicalHint')}
              error={errors.medicalNotes?.message}
              {...register('medicalNotes')}
            />
          </CardContent>
        </Card>

        <Button type="submit" size="lg" className="sm:justify-self-start" disabled={saving}>
          {saving ? t('common.saving') : isNew ? t('student.enrollSubmit') : t('common.save')}
        </Button>
      </form>
    </>
  );
}
