import { useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Lock, Plus, TriangleAlert, X } from 'lucide-react';
import {
  computeSubjectAverage,
  defaultPeriodId,
  EVALUATION_LETTER,
  EVALUATION_TYPES,
  parseFormula,
  parseGrade,
  uuidv7,
  type EvaluationType,
  type FormulaNode,
} from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@ecole/ui/components/dialog';
import { Label } from '@ecole/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ecole/ui/components/select';
import { cn } from '@ecole/ui/lib/utils';
import { ChoiceTiles } from '@/components/choice-tiles';
import { DateField } from '@/components/date-field';
import { InfoDisclosure } from '@/components/info-disclosure';
import { ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import type { OutboxEntry } from '@/db/db';
import {
  discardOutboxEntry,
  saveEvaluationLocally,
  saveGradeLocally,
} from '@/features/students/outbox';
import { useGradeOptions, useGradeSheet, usePendingGrades } from '@/features/grades/use-grades';

interface Column {
  id: string;
  type: EvaluationType;
  index: number;
  pending: OutboxEntry | null;
}
interface Cell {
  value: number | null;
  absent: boolean;
  version: number;
  pending: OutboxEntry | null;
}
const key = (evaluationId: string, studentId: string) => `${evaluationId}:${studentId}`;
const showGrade = (c: { value: number | null; absent: boolean } | undefined) =>
  c?.absent ? 'Abs' : c?.value == null ? '' : String(c.value).replace('.', ',');
const TYPE_ORDER = Object.fromEntries(EVALUATION_TYPES.map((t, i) => [t, i]));

/**
 * Grille de saisie d'une matière : une ligne par élève, une colonne par évaluation.
 * Chaque note est gardée sur le téléphone dès la sortie de la case (Entrée = élève suivant),
 * puis envoyée ; la moyenne se recalcule avec la formule de l'école.
 */
export default function GradeSheetPage() {
  const { t } = useTranslation();
  const { classeId = '', matiereId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const options = useGradeOptions();
  const periods = options.data?.periods ?? [];
  const periodId = params.get('periode') ?? defaultPeriodId(periods) ?? '';
  const query = useGradeSheet(classeId, matiereId, periodId);
  const pending = usePendingGrades();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const inputs = useRef(new Map<string, HTMLInputElement>());

  const sheet = query.data;

  // Colonnes : serveur + évaluations créées sur ce téléphone.
  const columns = useMemo<Column[]>(() => {
    if (!sheet) return [];
    const cols: Column[] = sheet.evaluations.map((e) => ({ ...e, pending: null }));
    for (const { entry, form } of pending.evaluations) {
      if (
        form.classroomId !== sheet.classroom.id ||
        form.subjectId !== sheet.subject.id ||
        form.periodId !== sheet.period.id ||
        cols.some((c) => c.id === form.id)
      )
        continue;
      const index = cols.filter((c) => c.type === form.type).length + 1;
      cols.push({ id: form.id, type: form.type, index, pending: entry });
    }
    return cols.sort((a, b) => TYPE_ORDER[a.type]! - TYPE_ORDER[b.type]! || a.index - b.index);
  }, [sheet, pending.evaluations]);

  const cells = useMemo(() => {
    const map = new Map<string, Cell>();
    for (const g of sheet?.grades ?? [])
      map.set(key(g.evaluationId, g.studentId), { ...g, pending: null });
    for (const { entry, form } of pending.grades) {
      const k = key(form.evaluationId, form.studentId);
      map.set(k, {
        value: form.value,
        absent: form.absent,
        version: map.get(k)?.version ?? 0,
        pending: entry,
      });
    }
    return map;
  }, [sheet, pending.grades]);

  const formula = useMemo<FormulaNode | null>(() => {
    try {
      return sheet ? parseFormula(sheet.formula) : null;
    } catch {
      return null;
    }
  }, [sheet]);

  const header = (
    <PageHeader
      title={sheet ? `${sheet.subject.name} · ${sheet.classroom.name}` : t('nav.grades')}
      description={
        sheet ? t('grades.sheetDescription', { count: sheet.students.length }) : undefined
      }
    />
  );
  if (options.isPending || (query.isPending && periodId))
    return (
      <>
        {header}
        <ListSkeleton />
      </>
    );
  if (!sheet)
    return (
      <>
        {header}
        <ListError
          error={query.error ?? options.error}
          onRetry={() => void (query.error ? query.refetch() : options.refetch())}
        />
      </>
    );

  const canEdit = sheet.canEdit;
  const average = (studentId: string) => {
    if (!formula) return null;
    const of = (type: EvaluationType) =>
      columns
        .filter((c) => c.type === type)
        .map((c) => {
          const cell = cells.get(key(c.id, studentId));
          return cell && !cell.absent ? cell.value : null;
        });
    const r = computeSubjectAverage(formula, {
      interrogations: of('INTERROGATION'),
      devoirs: of('DEVOIR'),
      compositions: of('COMPOSITION'),
    });
    return r.ok ? r.value : null;
  };

  function commit(evaluationId: string, studentId: string) {
    const k = key(evaluationId, studentId);
    const text = drafts[k];
    if (text === undefined) return;
    const current = cells.get(k);
    const clear = () => setDrafts(({ [k]: _, ...rest }) => rest);
    const fail = (message: string) => setErrors((e) => ({ ...e, [k]: message }));
    const trimmed = text.trim();
    let next: { value: number | null; absent: boolean };
    if (trimmed === '') next = { value: null, absent: false };
    else if (/^a(bs?)?\.?$/i.test(trimmed)) next = { value: null, absent: true };
    else {
      const parsed = parseGrade(trimmed);
      if (!parsed.ok) return fail(t(`grades.errors.${parsed.error}`));
      next = { value: parsed.value, absent: false };
    }
    setErrors(({ [k]: _, ...rest }) => rest);
    clear();
    if (showGrade(current) === showGrade(next) && !current?.pending?.error) return;
    void saveGradeLocally({ evaluationId, studentId, ...next }, current?.version ?? 0);
  }

  const focus = (row: number, col: number) => inputs.current.get(`${row}:${col}`)?.focus();

  const rejected = [
    ...pending.evaluations
      .filter((p) => p.entry.error && columns.some((c) => c.id === p.form.id))
      .map((p) => ({ entry: p.entry, label: t(`grades.types.${p.form.type}`) })),
    ...pending.grades
      .filter((p) => p.entry.error && columns.some((c) => c.id === p.form.evaluationId))
      .map((p) => {
        const s = sheet.students.find((st) => st.id === p.form.studentId);
        return { entry: p.entry, label: s ? `${s.lastName} ${s.firstNames}` : '' };
      }),
  ];
  const cellErrors = Object.entries(errors).map(([k, message]) => {
    const [evaluationId, studentId] = k.split(':');
    const s = sheet.students.find((st) => st.id === studentId);
    const c = columns.find((col) => col.id === evaluationId);
    return {
      k,
      message,
      label: `${s?.lastName ?? ''} ${s?.firstNames ?? ''} · ${c ? `${EVALUATION_LETTER[c.type]}${c.index}` : ''}`,
    };
  });

  return (
    <>
      {header}
      <div className="grid gap-4">
        <div className="grid items-end gap-3 sm:grid-cols-[16rem_auto] sm:justify-between">
          <div className="grid gap-1.5">
            <Label htmlFor="grade-period" className="text-[13px]">
              {t('grades.period')}
            </Label>
            <Select
              value={sheet.period.id}
              onValueChange={(id) => {
                setDrafts({});
                setErrors({});
                setParams({ periode: id }, { replace: true });
              }}
            >
              <SelectTrigger id="grade-period" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {periods.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="min-h-11 text-[15px]">
                    {p.label}
                    {p.locked && ` · ${t('grades.locked')}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {canEdit && (
            <Button onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" />
              {t('grades.addEvaluation')}
            </Button>
          )}
        </div>

        {sheet.period.locked && (
          <Alert variant="warning">
            <AlertDescription className="flex items-center gap-2">
              <Lock className="size-4 shrink-0" aria-hidden="true" />
              {t('grades.lockedText', { period: sheet.period.label })}
            </AlertDescription>
          </Alert>
        )}

        <InfoDisclosure summary={t('grades.helpTitle')}>
          <p>{t('grades.helpEntry')}</p>
          <p>{t('grades.helpAbsent')}</p>
          <p>{t('grades.helpAverage', { formula: sheet.formula })}</p>
        </InfoDisclosure>

        {rejected.length > 0 && (
          <Alert variant="danger">
            <AlertDescription className="grid gap-2">
              <span className="font-medium">{t('grades.rejectedTitle')}</span>
              <ul className="grid gap-2">
                {rejected.map((r) => (
                  <li
                    key={r.entry.id}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>
                      {r.label} : {r.entry.error}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void discardOutboxEntry(r.entry.id)}
                    >
                      <X aria-hidden="true" />
                      {t('grades.discard')}
                    </Button>
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {sheet.students.length === 0 ? (
          <p className="text-muted-foreground">{t('grades.noStudents')}</p>
        ) : columns.length === 0 ? (
          <p className="text-muted-foreground">
            {canEdit ? t('grades.noEvaluation') : t('grades.noEvaluationRead')}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border bg-surface">
            <table className="w-full border-collapse text-[14px]">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th
                    scope="col"
                    className="sticky left-0 z-10 bg-muted px-3 py-2 text-left font-medium"
                  >
                    {t('student.name')}
                  </th>
                  {columns.map((c) => (
                    <th key={c.id} scope="col" className="px-1 py-2 text-center font-medium">
                      <abbr
                        title={t('grades.columnTitle', {
                          type: t(`grades.types.${c.type}`),
                          index: c.index,
                        })}
                        className="no-underline"
                      >
                        {EVALUATION_LETTER[c.type]}
                        {c.index}
                      </abbr>
                      <span className="sr-only">
                        {t('grades.columnTitle', {
                          type: t(`grades.types.${c.type}`),
                          index: c.index,
                        })}
                      </span>
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t('grades.average')}
                  </th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {sheet.students.map((s, row) => {
                  const avg = average(s.id);
                  return (
                    <tr key={s.id} className="border-b last:border-b-0">
                      <th
                        scope="row"
                        className="sticky left-0 z-10 max-w-40 bg-surface px-3 py-1 text-left font-normal sm:max-w-none"
                      >
                        <span className="block truncate">
                          {s.lastName} {s.firstNames}
                        </span>
                      </th>
                      {columns.map((c, col) => {
                        const k = key(c.id, s.id);
                        const cell = cells.get(k);
                        const error = errors[k] ?? cell?.pending?.error;
                        const label = `${s.lastName} ${s.firstNames}, ${t('grades.columnTitle', { type: t(`grades.types.${c.type}`), index: c.index })}`;
                        return (
                          <td key={c.id} className="px-1 py-1 text-center">
                            {canEdit ? (
                              <input
                                ref={(el) => {
                                  if (el) inputs.current.set(`${row}:${col}`, el);
                                  else inputs.current.delete(`${row}:${col}`);
                                }}
                                aria-label={label}
                                aria-invalid={error ? true : undefined}
                                inputMode="decimal"
                                autoComplete="off"
                                enterKeyHint="next"
                                value={drafts[k] ?? showGrade(cell)}
                                onChange={(e) => setDrafts((d) => ({ ...d, [k]: e.target.value }))}
                                onBlur={() => commit(c.id, s.id)}
                                onFocus={(e) => e.target.select()}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === 'ArrowDown') {
                                    e.preventDefault();
                                    if (row + 1 < sheet.students.length) focus(row + 1, col);
                                    else commit(c.id, s.id);
                                  } else if (e.key === 'ArrowUp' && row > 0) {
                                    e.preventDefault();
                                    focus(row - 1, col);
                                  }
                                }}
                                className={cn(
                                  'h-11 w-16 rounded-lg border border-input bg-transparent text-center text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 lg:text-[15px]',
                                  error && 'border-danger bg-danger-soft',
                                )}
                              />
                            ) : (
                              <span>{showGrade(cell) || '—'}</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-1 text-right font-medium" data-testid="average">
                        {avg === null ? '—' : String(avg.toFixed(2)).replace('.', ',')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {cellErrors.length > 0 && (
          <ul role="alert" className="grid gap-1 text-[13px] font-medium text-danger">
            {cellErrors.map((e) => (
              <li key={e.k} className="flex items-center gap-2">
                <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
                {e.label} : {e.message}
              </li>
            ))}
          </ul>
        )}
      </div>

      <AddEvaluationDialog
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={(type, date) => {
          setAdding(false);
          void saveEvaluationLocally({
            id: uuidv7(),
            classroomId: sheet.classroom.id,
            subjectId: sheet.subject.id,
            periodId: sheet.period.id,
            type,
            date,
          });
        }}
      />
    </>
  );
}

function AddEvaluationDialog({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (type: EvaluationType, date: string | null) => void;
}) {
  const { t } = useTranslation();
  const [type, setType] = useState<EvaluationType>('INTERROGATION');
  const [date, setDate] = useState('');
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('grades.addEvaluation')}</DialogTitle>
          <DialogDescription>{t('grades.addEvaluationText')}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            onAdd(type, date || null);
            setDate('');
          }}
        >
          <ChoiceTiles
            legend={t('grades.type')}
            name="evaluation-type"
            options={EVALUATION_TYPES.map((v) => ({ value: v, label: t(`grades.types.${v}`) }))}
            value={type}
            onChange={setType}
          />
          <DateField label={t('grades.date')} value={date} onChange={setDate} />
          <DialogFooter>
            <Button type="submit">{t('grades.add')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
