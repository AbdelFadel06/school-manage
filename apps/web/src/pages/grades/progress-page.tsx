import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CircleCheck } from 'lucide-react';
import { Checkbox } from '@ecole/ui/components/checkbox';
import { Label } from '@ecole/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ecole/ui/components/select';
import { InfoDisclosure } from '@/components/info-disclosure';
import { EmptyState, ListError, ListSkeleton } from '@/components/list-states';
import { PageHeader } from '@/components/page-header';
import { incomplete } from '@/features/grades/incomplete';
import { ProgressBadge } from '@/features/grades/progress-badge';
import { useGradeProgress } from '@/features/grades/use-grades';

/**
 * Suivi des notes : matières incomplètes de la période, par classe. L'enseignant voit
 * ses matières, le professeur principal toute sa classe, la direction toute l'école.
 */
export default function ProgressPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const query = useGradeProgress(params.get('periode') ?? '');
  const [onlyIncomplete, setOnlyIncomplete] = useState(true);
  const data = query.data;

  const header = (
    <PageHeader
      title={t('progress.title')}
      description={
        data ? t(data.scope === 'ALL' ? 'progress.scopeAll' : 'progress.scopeMine') : undefined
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

  const rows = onlyIncomplete ? incomplete(data.rows) : data.rows;
  const classes = [...new Map(rows.map((r) => [r.classroomId, r.classroomName])).entries()];

  return (
    <>
      {header}
      <div className="grid grid-cols-1 gap-4">
        <InfoDisclosure summary={t('progress.helpTitle')}>
          <p>{t('progress.helpRules')}</p>
          <p>{t('progress.helpWho')}</p>
        </InfoDisclosure>
        <div className="grid items-end gap-3 sm:grid-cols-[16rem_auto] sm:justify-start sm:gap-6">
          <div className="grid gap-1.5">
            <Label htmlFor="progress-period" className="text-[13px]">
              {t('grades.period')}
            </Label>
            <Select
              value={data.period?.id ?? ''}
              onValueChange={(id) => setParams({ periode: id }, { replace: true })}
            >
              <SelectTrigger id="progress-period" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {data.periods.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="min-h-11 text-[15px]">
                    {p.label}
                    {p.locked && ` · ${t('grades.locked')}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
            <Checkbox
              checked={onlyIncomplete}
              onCheckedChange={(v) => setOnlyIncomplete(v === true)}
            />
            {t('progress.onlyIncomplete')}
          </label>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon={CircleCheck}
            title={data.rows.length ? t('progress.allDone') : t('progress.nothing')}
            text={data.period ? t('progress.allDoneText', { period: data.period.label }) : ''}
          />
        ) : (
          classes.map(([classId, className]) => (
            <section key={classId} className="grid grid-cols-1 gap-2" aria-label={className}>
              <h2 className="text-[18px] leading-tight font-semibold lg:text-[20px]">
                {className}
              </h2>
              <ul className="grid grid-cols-1 gap-2">
                {rows
                  .filter((r) => r.classroomId === classId)
                  .map((r) => {
                    const content = (
                      <>
                        <span className="grid min-w-0 flex-1 gap-0.5">
                          <span className="font-medium">{r.subjectName}</span>
                          <span className="text-[13px] text-muted-foreground">
                            {r.teacherName ?? t('progress.noTeacher')}
                            {r.evaluations > 0 &&
                              ` · ${t('progress.evaluations', { count: r.evaluations })}`}
                          </span>
                        </span>
                        <ProgressBadge row={r} />
                      </>
                    );
                    return (
                      <li key={r.subjectId} data-testid="progress-row">
                        {r.mine ? (
                          <Link
                            to={`/notes/${r.classroomId}/${r.subjectId}?periode=${data.period?.id ?? ''}`}
                            className="flex min-h-14 items-center gap-3 rounded-xl border bg-surface p-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {content}
                            <ArrowRight
                              className="size-5 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          </Link>
                        ) : (
                          <div className="flex min-h-14 items-center gap-3 rounded-xl border bg-surface p-3">
                            {content}
                          </div>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))
        )}
      </div>
    </>
  );
}
