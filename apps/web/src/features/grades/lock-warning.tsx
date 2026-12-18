import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { incomplete } from './incomplete';
import { useGradeProgress } from './use-grades';

/** Avant de verrouiller : matières encore incomplètes dans la période. */
export function LockWarning({ periodId }: { periodId: string }) {
  const { t } = useTranslation();
  const { data } = useGradeProgress(periodId);
  const rows = data ? incomplete(data.rows) : [];
  if (rows.length === 0) return null;
  return (
    <Alert variant="warning">
      <AlertDescription className="grid gap-1">
        <span className="flex items-center gap-2 font-medium">
          <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
          {t('progress.lockWarning', { count: rows.length })}
        </span>
        <span>
          {rows
            .slice(0, 5)
            .map((r) => `${r.classroomName} · ${r.subjectName}`)
            .join(', ')}
          {rows.length > 5 && '…'}
        </span>
      </AlertDescription>
    </Alert>
  );
}
