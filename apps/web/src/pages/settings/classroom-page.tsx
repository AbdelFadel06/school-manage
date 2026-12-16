import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { z } from 'zod';
import {
  classroomUpdateSchema,
  classSubjectsInputSchema,
  type Classroom,
  type Curriculum,
} from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent } from '@ecole/ui/components/card';
import { Input } from '@ecole/ui/components/input';
import { toast } from '@ecole/ui/components/sonner';
import { TextField } from '@ecole/ui/components/text-field';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import { optionalNumber } from '@/features/classes/numbers';
import { TeacherSelect } from '@/features/classes/teacher-select';
import {
  useCurriculum,
  useDeleteClassroom,
  useSaveClassroom,
} from '@/features/classes/use-curriculum';
import { useOnline } from '@/hooks/use-online';
import { ApiError } from '@/lib/api-client';
import { applyServerErrors } from '@/lib/form-errors';

const formSchema = z.object({
  ...classroomUpdateSchema.shape,
  ...classSubjectsInputSchema.shape,
});
type FormValues = z.infer<typeof formSchema>;

/** Une classe : nom, effectif maximum, professeur principal, enseignants par matière. */
export default function ClassroomPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const query = useCurriculum();
  if (query.isPending) return <ListSkeleton />;
  if (!query.data) return <ListError error={query.error} onRetry={() => void query.refetch()} />;
  const classroom = query.data.classrooms.find((c) => c.id === id);
  if (!classroom) return <p className="text-muted-foreground">{t('classes.notFound')}</p>;
  return <ClassroomForm key={classroom.id} data={query.data} classroom={classroom} />;
}

function ClassroomForm({ data, classroom }: { data: Curriculum; classroom: Classroom }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const online = useOnline();
  const save = useSaveClassroom(classroom.id);
  const remove = useDeleteClassroom();
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState('');
  const { levelId, seriesId } = classroom;
  const program =
    data.programs.find((p) => p.levelId === levelId && p.seriesId === seriesId)?.subjects ?? [];

  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: classroom.name,
      capacity: classroom.capacity,
      mainTeacherId: classroom.mainTeacherId,
      subjects: program.map(({ subjectId }) => {
        const own = classroom.subjects.find((s) => s.subjectId === subjectId);
        return {
          subjectId,
          teacherId: own?.teacherId ?? null,
          coefficientOverride: own?.coefficientOverride ?? null,
        };
      }),
    },
  });

  const onSubmit = handleSubmit(async ({ subjects, ...info }) => {
    setFormError('');
    try {
      await save.mutateAsync({
        info,
        // Même coefficient que le niveau : ce n'est pas une exception.
        subjects: {
          subjects: subjects.map((s, i) => ({
            ...s,
            coefficientOverride:
              s.coefficientOverride === program[i]?.coefficient ? null : s.coefficientOverride,
          })),
        },
      });
      toast.success(t('classes.classSaved'));
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['name', 'capacity'] as const));
    }
  });

  const confirmDelete = async () => {
    try {
      // mutateAsync : la classe disparaît de la liste, donc ce composant, avant la fin de l'appel.
      await remove.mutateAsync(classroom.id);
      toast.success(t('classes.deleted', { name: classroom.name }));
      void navigate('/parametres/classes', { replace: true });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t('common.loadError'));
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        title={classroom.name}
        actions={
          <Button variant="outline" disabled={!online} onClick={() => setDeleting(true)}>
            <Trash2 aria-hidden="true" />
            {t('classes.delete')}
          </Button>
        }
        help={{
          summary: t('classes.classHelpTitle'),
          content: (
            <>
              <p>{t('classes.classHelpTeachers')}</p>
              <p>{t('classes.classHelpCoefficient')}</p>
            </>
          ),
        }}
      />
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <Card>
          <CardContent className="grid grid-cols-2 gap-3 px-4 sm:grid-cols-3 sm:px-6">
            <TextField
              label={t('classes.name')}
              readOnly={!online}
              error={errors.name?.message}
              {...register('name')}
            />
            <TextField
              label={t('classes.capacity')}
              inputMode="numeric"
              placeholder={t('classes.optional')}
              readOnly={!online}
              error={errors.capacity?.message}
              {...register('capacity', { setValueAs: optionalNumber })}
            />
            <div className="col-span-2 grid sm:col-span-1">
              <Controller
                control={control}
                name="mainTeacherId"
                render={({ field }) => (
                  <TeacherSelect
                    label={t('classes.mainTeacher')}
                    teachers={data.teachers}
                    value={field.value}
                    disabled={!online}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="grid gap-4 px-4 sm:px-6">
            <h2 className="text-[18px] leading-tight font-semibold lg:text-[20px]">
              {t('classes.classSubjects')}
            </h2>
            {data.teachers.length === 0 && (
              <p className="text-[14px] text-muted-foreground">{t('classes.noTeacherYet')}</p>
            )}
            {program.length === 0 ? (
              <p className="text-muted-foreground">
                <Link
                  className="font-medium text-primary underline"
                  to={`/parametres/classes/matieres/${levelId}${seriesId ? `/${seriesId}` : ''}`}
                >
                  {t('classes.defineSubjects')}
                </Link>
              </p>
            ) : (
              <ul className="divide-y">
                {program.map(({ subjectId, coefficient }, i) => {
                  const name = data.subjects.find((s) => s.id === subjectId)?.name ?? '';
                  const error = errors.subjects?.[i]?.coefficientOverride?.message;
                  return (
                    <li
                      key={subjectId}
                      className="grid grid-cols-[5rem_1fr] items-center gap-2 py-3 sm:grid-cols-[1fr_5rem_16rem]"
                    >
                      <span className="col-span-2 font-medium sm:col-span-1">{name}</span>
                      <Input
                        inputMode="numeric"
                        className="text-center tabular-nums"
                        placeholder={String(coefficient)}
                        aria-label={t('classes.coefficientOf', { name })}
                        aria-invalid={error ? true : undefined}
                        readOnly={!online}
                        {...register(`subjects.${i}.coefficientOverride`, {
                          setValueAs: optionalNumber,
                        })}
                      />
                      <Controller
                        control={control}
                        name={`subjects.${i}.teacherId`}
                        render={({ field }) => (
                          <TeacherSelect
                            label={t('classes.teacherOf', { name })}
                            hideLabel
                            teachers={data.teachers}
                            value={field.value}
                            disabled={!online}
                            onChange={field.onChange}
                          />
                        )}
                      />
                      {error && (
                        <p
                          role="alert"
                          className="col-span-full text-[13px] font-medium text-destructive"
                        >
                          {error}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {formError && (
          <Alert variant="danger">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        <Button
          type="submit"
          size="lg"
          className="sm:justify-self-start"
          disabled={!online || save.isPending}
        >
          {save.isPending ? t('common.saving') : t('common.save')}
        </Button>
      </form>

      {deleting && (
        <ConfirmDialog
          open
          title={t('classes.deleteTitle', { name: classroom.name })}
          description={t('classes.deleteText')}
          confirmLabel={t('classes.delete')}
          destructive
          pending={remove.isPending}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleting(false)}
        />
      )}
    </>
  );
}
