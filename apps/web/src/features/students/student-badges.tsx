import { useTranslation } from 'react-i18next';
import { CloudUpload, TriangleAlert } from 'lucide-react';
import { Badge } from '@ecole/ui/components/badge';
import type { OutboxEntry } from '@/db/db';

/** État d'un élève : nouveau, redoublant, en attente d'envoi, à corriger. */
export function StudentBadges({
  type,
  repeating,
  pending,
}: {
  type: 'NEW' | 'RETURNING';
  repeating: boolean;
  pending: OutboxEntry | null;
}) {
  const { t } = useTranslation();
  return (
    <>
      {type === 'NEW' && <Badge variant="info">{t('student.new')}</Badge>}
      {repeating && <Badge variant="secondary">{t('student.repeating')}</Badge>}
      {pending?.error ? (
        <Badge variant="danger">
          <TriangleAlert aria-hidden="true" />
          {t('student.toFix')}
        </Badge>
      ) : (
        pending && (
          <Badge variant="warning">
            <CloudUpload aria-hidden="true" />
            {t('student.notSent')}
          </Badge>
        )
      )}
    </>
  );
}
