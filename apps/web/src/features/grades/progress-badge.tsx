import { useTranslation } from 'react-i18next';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import type { GradeProgress } from '@ecole/shared';
import { Badge } from '@ecole/ui/components/badge';

type Row = GradeProgress['rows'][number];

/** État de la saisie d'une matière : toujours un libellé, jamais la couleur seule. */
export function ProgressBadge({ row }: { row: Row }) {
  const { t } = useTranslation();
  if (row.status === 'COMPLETE')
    return (
      <Badge variant="success">
        <CircleCheck aria-hidden="true" />
        {t('progress.complete')}
      </Badge>
    );
  return (
    <Badge variant="warning">
      <TriangleAlert aria-hidden="true" />
      {row.status === 'NO_EVALUATION'
        ? t('progress.noEvaluation')
        : row.missing > 0
          ? t('progress.missing', { count: row.missing })
          : t('progress.withoutAverage', { count: row.withoutAverage })}
    </Badge>
  );
}
