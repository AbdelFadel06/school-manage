import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { CircleCheck, Download, FileUp, TriangleAlert } from 'lucide-react';
import {
  IMPORT_COLUMNS,
  parseCsv,
  parseImportRows,
  uuidv7,
  type ImportCell,
  type ImportColumnKey,
  type ImportRow,
} from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Badge } from '@ecole/ui/components/badge';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent } from '@ecole/ui/components/card';
import { Checkbox } from '@ecole/ui/components/checkbox';
import { toast } from '@ecole/ui/components/sonner';
import { useCurrentUser } from '@/auth/use-auth';
import { InfoDisclosure } from '@/components/info-disclosure';
import { ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import { saveImportedStudentsLocally } from '@/features/students/outbox';
import { mergePending, usePendingStudents, useStudentList } from '@/features/students/use-students';
import { buildXlsx, downloadBytes } from '@/features/students/xlsx';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const loadReader = () => import('read-excel-file/browser');

/** Texte d'un CSV : UTF-8, sinon Windows-1252 (CSV enregistré par Excel en français). */
function decode(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

async function readRows(file: File): Promise<ImportCell[][]> {
  if (/\.csv$|\.txt$/i.test(file.name)) return parseCsv(decode(await file.arrayBuffer()));
  const { readSheet } = await loadReader();
  return (await readSheet(file)) as ImportCell[][];
}

/**
 * Import d'élèves depuis Excel ou CSV : modèle à remplir, aperçu ligne par ligne,
 * puis inscription des lignes valides (gardées sur le téléphone, envoyées ensuite).
 */
export default function ImportPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const list = useStudentList();
  const pending = usePendingStudents();
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<{ missing: ImportColumnKey[]; rows: ImportRow[] } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [saving, setSaving] = useState(false);

  // Lecture d'Excel et liste des élèves utilisables hors ligne.
  useEffect(() => {
    void loadReader();
    void import('./students-page');
  }, []);

  const data = list.data;
  const columnTitle = (key: ImportColumnKey) => IMPORT_COLUMNS.find((c) => c.key === key)!.title;

  async function onFile(file: File | undefined) {
    if (!file || !data) return;
    setFileName(file.name);
    setFailed(false);
    setOnlyErrors(false);
    try {
      const rows = await readRows(file);
      setResult(
        parseImportRows(rows, {
          classrooms: data.classrooms,
          existing: mergePending(data, pending),
          newId: uuidv7,
        }),
      );
    } catch {
      setResult(null);
      setFailed(true);
    } finally {
      if (input.current) input.current.value = '';
    }
  }

  function downloadTemplate() {
    const titles = IMPORT_COLUMNS.map((c) => c.title);
    const example = [
      'AGOSSOU',
      'Koffi Éric',
      'M',
      '02/03/2015',
      'Cotonou',
      data?.classrooms[0]?.name ?? '6e A',
      'AGOSSOU Awa',
      '01 97 00 00 01',
      'Mère',
      'Béninoise',
      '',
      '',
      'Non',
    ];
    const bytes = buildXlsx([
      {
        name: t('import.sheetStudents'),
        rows: [titles, example],
        widths: titles.map((title) => Math.max(14, title.length + 4)),
      },
      {
        name: t('import.sheetClasses'),
        rows: [
          [t('import.sheetClassesTitle', { year: data?.yearLabel ?? '' })],
          ...(data?.classrooms ?? []).map((c) => [c.name]),
        ],
        widths: [36],
      },
    ]);
    downloadBytes(bytes, t('import.templateFile'), XLSX_TYPE);
  }

  async function submit() {
    const forms = result?.rows.flatMap((r) => (r.form ? [r.form] : [])) ?? [];
    if (forms.length === 0) return;
    setSaving(true);
    try {
      await saveImportedStudentsLocally(forms);
      toast.success(
        t(navigator.onLine ? 'import.saved' : 'import.savedOffline', { count: forms.length }),
      );
      void navigate('/eleves');
    } finally {
      setSaving(false);
    }
  }

  const header = (
    <PageHeader
      title={t('import.title')}
      description={data?.yearLabel ? t('import.description', { year: data.yearLabel }) : undefined}
    />
  );
  if (list.isPending)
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
        <ListError error={list.error} onRetry={() => void list.refetch()} />
      </>
    );
  if (!data.yearLabel || data.classrooms.length === 0)
    return (
      <>
        {header}
        <Alert variant="warning">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            {data.yearLabel ? t('student.noClass') : t('student.noYear')}
            {user && (
              <Button size="sm" variant="outline" asChild>
                <Link to={data.yearLabel ? '/parametres/classes' : '/parametres/annee'}>
                  {data.yearLabel ? t('settings.classes') : t('settings.year')}
                </Link>
              </Button>
            )}
          </AlertDescription>
        </Alert>
      </>
    );

  const rows = result?.rows ?? [];
  const ready = rows.filter((r) => r.form).length;
  const refused = rows.length - ready;
  const shown = onlyErrors ? rows.filter((r) => !r.form) : rows;
  const messages = (r: ImportRow) =>
    (Object.entries(r.errors) as Array<[ImportColumnKey | 'row', string]>).map(([key, message]) =>
      key === 'row' ? message : `${columnTitle(key)} : ${message}`,
    );

  return (
    <>
      {header}
      <div className="grid gap-4 pb-24">
        <Card>
          <CardContent className="grid gap-4 px-4 sm:px-6">
            <h2 className="text-[18px] leading-tight font-semibold lg:text-[20px]">
              {t('import.step1')}
            </h2>
            <InfoDisclosure summary={t('import.helpTitle')}>
              <p>
                {t('import.helpRequired')}{' '}
                <strong>
                  {IMPORT_COLUMNS.filter((c) => c.required)
                    .map((c) => c.title)
                    .join(', ')}
                </strong>
                .
              </p>
              <p>
                {t('import.helpOptional')}{' '}
                {IMPORT_COLUMNS.filter((c) => !c.required)
                  .map((c) => c.title)
                  .join(', ')}
                .
              </p>
              <p>{t('import.helpFormats')}</p>
              <p>
                {t('import.helpClasses', {
                  classes: data.classrooms.map((c) => c.name).join(', '),
                })}
              </p>
              <p>{t('import.helpAgain')}</p>
            </InfoDisclosure>
            <div className="grid gap-3 sm:grid-cols-2">
              <Button variant="outline" onClick={downloadTemplate}>
                <Download aria-hidden="true" />
                {t('import.template')}
              </Button>
              <Button variant="outline" onClick={() => input.current?.click()}>
                <FileUp aria-hidden="true" />
                {t('import.choose')}
              </Button>
              <input
                ref={input}
                type="file"
                accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                className="sr-only"
                aria-label={t('import.choose')}
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
            </div>
            {fileName && (
              <p className="text-[13px] text-muted-foreground">
                {t('import.file', { name: fileName })}
              </p>
            )}
          </CardContent>
        </Card>

        {failed && (
          <Alert variant="danger">
            <AlertDescription>{t('import.unreadable')}</AlertDescription>
          </Alert>
        )}
        {result && result.missing.length > 0 && (
          <Alert variant="danger">
            <AlertDescription>
              {t('import.missing', {
                columns: result.missing.map(columnTitle).join(', '),
              })}
            </AlertDescription>
          </Alert>
        )}
        {result && result.missing.length === 0 && rows.length === 0 && (
          <Alert variant="warning">
            <AlertDescription>{t('import.empty')}</AlertDescription>
          </Alert>
        )}

        {rows.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-2" data-testid="import-summary">
              <Badge variant="success">
                <CircleCheck aria-hidden="true" />
                {t('import.ready', { count: ready })}
              </Badge>
              {refused > 0 && (
                <Badge variant="danger">
                  <TriangleAlert aria-hidden="true" />
                  {t('import.refused', { count: refused })}
                </Badge>
              )}
            </div>
            {refused > 0 && (
              <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-[15px]">
                <Checkbox checked={onlyErrors} onCheckedChange={(v) => setOnlyErrors(v === true)} />
                {t('import.onlyErrors')}
              </label>
            )}
            <ul className="grid gap-2">
              {shown.map((r) => (
                <li
                  key={r.line}
                  data-testid="import-row"
                  className="grid gap-1 rounded-xl border bg-surface p-3 sm:grid-cols-[4rem_minmax(0,1fr)_8rem_auto] sm:items-center sm:gap-3"
                >
                  <span className="text-[13px] text-muted-foreground tabular-nums">
                    {t('import.line', { line: r.line })}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {r.lastName || '—'} {r.firstNames}
                    </span>
                    {!r.form && (
                      <ul className="mt-1 grid gap-0.5 text-[13px] text-danger">
                        {messages(r).map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    )}
                  </span>
                  <span className="text-[13px] text-muted-foreground">{r.classroomName}</span>
                  <span>
                    {r.form ? (
                      <Badge variant="success">
                        <CircleCheck aria-hidden="true" />
                        {t('import.ok')}
                      </Badge>
                    ) : (
                      <Badge variant="danger">
                        <TriangleAlert aria-hidden="true" />
                        {t('import.notImported')}
                      </Badge>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {rows.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+57px)] z-20 border-t bg-surface/95 p-3 backdrop-blur lg:bottom-0 lg:left-60 print:hidden">
          <div className="mx-auto flex max-w-[1200px] items-center justify-end gap-3">
            <Button
              className="w-full sm:w-auto"
              disabled={ready === 0 || saving}
              onClick={() => void submit()}
            >
              {t('import.submit', { count: ready })}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
