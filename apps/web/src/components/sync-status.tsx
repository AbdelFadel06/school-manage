import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, CloudOff, RefreshCw, TriangleAlert } from 'lucide-react';
import { Badge } from '@ecole/ui/components/badge';
import { activeSchoolId, db } from '@/db/db';
import { useOnline } from '@/hooks/use-online';

/** Indicateur permanent de l'état de synchronisation (icône + libellé, jamais la couleur seule). */
export function SyncStatus() {
  const { t } = useTranslation();
  const online = useOnline();
  const entries = useLiveQuery(
    () => db.outbox.filter((e) => e.schoolId === activeSchoolId()).toArray(),
    [],
    [],
  );
  const toFix = entries.filter((e) => e.error).length;
  const pending = entries.length - toFix;

  if (toFix > 0) {
    return (
      <Badge variant="danger" role="status">
        <TriangleAlert aria-hidden="true" />
        {t('sync.toFix', { count: toFix })}
      </Badge>
    );
  }
  if (!online) {
    return (
      <Badge variant="warning" role="status">
        <CloudOff aria-hidden="true" />
        {t('sync.offline', { count: pending })}
      </Badge>
    );
  }
  if (pending > 0) {
    return (
      <Badge variant="info" role="status">
        <RefreshCw aria-hidden="true" />
        {t('sync.syncing')}
      </Badge>
    );
  }
  return (
    <Badge variant="success" role="status">
      <CheckCircle2 aria-hidden="true" />
      {t('sync.synced')}
    </Badge>
  );
}
