import { useId, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import {
  BENIN_CATALOG,
  programInputSchema,
  validateFormula,
  type Curriculum,
  type Level,
  type ProgramInput,
} from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent } from '@ecole/ui/components/card';
import { Input } from '@ecole/ui/components/input';
import { toast } from '@ecole/ui/components/sonner';
import { TextField } from '@ecole/ui/components/text-field';
import { ChoiceTiles } from '@/components/choice-tiles';
import { InfoDisclosure } from '@/components/info-disclosure';
import { ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import { optionalNumber } from '@/features/classes/numbers';
import { useCurriculum, useSaveProgram } from '@/features/classes/use-curriculum';
import { FormulaPreview } from '@/features/school/formula-preview';
import { useOnline } from '@/hooks/use-online';
import { ApiError } from '@/lib/api-client';

/** Matières et coefficients d'un niveau (et d'une série au 2nd cycle), et sa formule de moyenne. */
export default function ProgramPage() {
  const { t } = useTranslation();
  const { levelId, seriesId = null } = useParams();
  const query = useCurriculum();
  if (query.isPending) return <ListSkeleton />;
  if (!query.data) return <ListError error={query.error} onRetry={() => void query.refetch()} />;
  const level = query.data.levels.find((l) => l.id === levelId);
  if (!level) return <p className="text-muted-foreground">{t('classes.notFound')}</p>;
  return (
    <ProgramForm
      key={`${level.id}:${seriesId ?? ''}`}
      data={query.data}
      level={level}
      seriesId={seriesId}
    />
  );
}

function ProgramForm({
  data,
  level,
  seriesId,
}: {
  data: Curriculum;
  level: Level;
  seriesId: string | null;
}) {
  const { t } = useTranslation();
  const online = useOnline();
  const listId = useId();
  const save = useSaveProgram();
  const [newName, setNewName] = useState('');
  const [newError, setNewError] = useState('');
  const [formError, setFormError] = useState('');
  const [ownFormula, setOwnFormula] = useState(level.gradeFormula !== null);
  const [formula, setFormula] = useState(level.gradeFormula ?? data.schoolFormula);
  const [formulaError, setFormulaError] = useState('');
  const subjectName = (id: string) => data.subjects.find((s) => s.id === id)?.name ?? '';
  const saved = data.programs.find((p) => p.levelId === level.id && p.seriesId === seriesId);

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProgramInput>({
    resolver: zodResolver(programInputSchema),
    defaultValues: {
      levelId: level.id,
      seriesId,
      subjects:
        saved?.subjects.map((s) => ({
          name: subjectName(s.subjectId),
          coefficient: s.coefficient,
        })) ?? [],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'subjects' });

  const add = () => {
    const name = newName.trim();
    const known = fields.some(
      (f) => f.name.toLocaleLowerCase('fr') === name.toLocaleLowerCase('fr'),
    );
    if (name.length < 2) return setNewError(t('classes.subjectNameRequired'));
    if (known) return setNewError(t('classes.subjectKnown'));
    append({ name, coefficient: 1 }, { shouldFocus: false });
    setNewName('');
    setNewError('');
  };

  const onSubmit = handleSubmit(async (program) => {
    setFormError('');
    // Une matière tapée mais pas ajoutée serait perdue sans prévenir.
    if (newName.trim()) return setNewError(t('classes.subjectNotAdded'));
    const check = ownFormula ? validateFormula(formula) : null;
    if (check && !check.ok) return setFormulaError(check.message);
    try {
      await save.mutateAsync({ program, gradeFormula: ownFormula ? formula : null });
      toast.success(t('classes.programSaved'));
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : t('common.loadError'));
    }
  });

  const series = data.series.find((s) => s.id === seriesId)?.code;
  const title = series ? `${level.name} ${series}` : level.name;
  const source = BENIN_CATALOG.flatMap((c) => c.levels).find((l) => l.name === level.name)?.source;

  return (
    <>
      <PageHeader
        title={t('classes.programTitle', { name: title })}
        help={{
          summary: t('classes.programHelpTitle'),
          content: (
            <>
              <p>{t('classes.programHelpScope', { name: title })}</p>
              <p>{t('classes.programHelpException')}</p>
              {source && <p>{t('classes.programHelpSource', { source })}</p>}
            </>
          ),
        }}
      />
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <fieldset disabled={!online} className="grid gap-4">
          <Card>
            <CardContent className="grid gap-4 px-4 sm:px-6">
              <div className="flex items-center justify-between gap-3 text-[13px] font-medium text-muted-foreground">
                <span>{t('classes.subject')}</span>
                {/* Au-dessus de la colonne des coefficients (champ 80 px + corbeille 44 px). */}
                <span className="w-33">{t('classes.coefficient')}</span>
              </div>
              {fields.length === 0 && (
                <p className="text-muted-foreground">{t('classes.noSubject')}</p>
              )}
              <ul className="grid gap-2">
                {fields.map((f, i) => {
                  const error =
                    errors.subjects?.[i]?.coefficient?.message ??
                    errors.subjects?.[i]?.name?.message;
                  return (
                    <li key={f.id} className="grid gap-1">
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1">{f.name}</span>
                        <Input
                          inputMode="numeric"
                          className="w-20 text-center tabular-nums"
                          aria-label={t('classes.coefficientOf', { name: f.name })}
                          aria-invalid={error ? true : undefined}
                          {...register(`subjects.${i}.coefficient`, {
                            setValueAs: optionalNumber,
                          })}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-11 shrink-0 text-muted-foreground"
                          aria-label={t('classes.removeSubject', { name: f.name })}
                          onClick={() => remove(i)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                      {error && (
                        <p role="alert" className="text-[13px] font-medium text-destructive">
                          {error}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="grid grid-cols-[1fr_auto] gap-2 border-t pt-4">
                <TextField
                  label={t('classes.addSubject')}
                  list={listId}
                  value={newName}
                  maxLength={60}
                  error={newError}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setNewError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    e.preventDefault(); // n'enregistre pas toute la page
                    add();
                  }}
                />
                <datalist id={listId}>
                  {data.subjects
                    .filter((s) => !fields.some((f) => f.name === s.name))
                    .map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                </datalist>
                {/* Décalé de la hauteur du libellé : aligné sur le champ, même avec une erreur. */}
                <Button type="button" variant="outline" className="mt-[25.5px]" onClick={add}>
                  <Plus aria-hidden="true" />
                  {t('classes.addShort2')}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="grid gap-4 px-4 sm:px-6">
              <ChoiceTiles
                legend={t('classes.formulaFor', { level: level.name })}
                name="formula-scope"
                options={[
                  { value: 'school', label: t('classes.formulaSchool') },
                  { value: 'own', label: t('classes.formulaOwn') },
                ]}
                value={ownFormula ? 'own' : 'school'}
                disabled={!online}
                onChange={(v) => {
                  setOwnFormula(v === 'own');
                  setFormulaError('');
                }}
              />
              {ownFormula && (
                <div className="grid gap-1.5">
                  <TextField
                    label={t('classes.formula')}
                    value={formula}
                    error={formulaError}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => {
                      setFormula(e.target.value);
                      setFormulaError('');
                    }}
                  />
                  <FormulaPreview formula={formula} />
                </div>
              )}
              <InfoDisclosure summary={t('schoolSettings.formulaHelpTitle')}>
                <p>{t('classes.formulaCurrent', { formula: data.schoolFormula })}</p>
                <p>{t('schoolSettings.formulaHelp')}</p>
                <p>{t('schoolSettings.formulaHelpAdvanced')}</p>
              </InfoDisclosure>
            </CardContent>
          </Card>
        </fieldset>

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
    </>
  );
}
