import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CloudOff, type LucideIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { Skeleton } from '@ecole/ui/components/skeleton';
import { ApiError } from '@/lib/api-client';

/** Chargement : squelettes à la forme des lignes. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-2" aria-busy="true" aria-label={t('common.loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16 rounded-xl" />
      ))}
    </div>
  );
}

/** Erreur (ou hors ligne) avec « Réessayer ». */
export function ListError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  const offline = error instanceof ApiError && error.isOffline;
  return (
    <Alert variant={offline ? 'warning' : 'danger'}>
      {offline && <CloudOff aria-hidden="true" />}
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        {offline
          ? t('common.offlineList')
          : error instanceof ApiError
            ? error.message
            : t('common.loadError')}
        <Button size="sm" variant="outline" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

/** Liste vide : message + action. */
export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-surface px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <div className="grid gap-1">
        <p className="font-semibold">{title}</p>
        <p className="text-muted-foreground">{text}</p>
      </div>
      {action}
    </div>
  );
}
