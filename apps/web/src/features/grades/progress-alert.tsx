import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight, TriangleAlert } from 'lucide-react';
import { incomplete } from './incomplete';
import { useGradeProgress } from './use-grades';

/** Bandeau « N matières à compléter » vers le suivi des notes ; rien si tout est complet. */
export function ProgressAlert({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { data } = useGradeProgress();
  const count = data ? incomplete(data.rows).length : 0;
  if (!data?.period || count === 0) return null;
  return (
    <Link
      to="/notes/suivi"
      className={`flex min-h-14 items-center gap-3 rounded-xl border border-warning/30 bg-warning-soft p-3 font-medium text-warning outline-none focus-visible:ring-2 focus-visible:ring-ring ${className ?? ''}`}
    >
      <TriangleAlert className="size-5 shrink-0" aria-hidden="true" />
      <span className="flex-1">{t('progress.alert', { count, period: data.period.label })}</span>
      <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
    </Link>
  );
}
