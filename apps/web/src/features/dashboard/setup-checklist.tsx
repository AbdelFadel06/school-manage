import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import type { DashboardSummary } from '@ecole/shared';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@ecole/ui/components/card';
import { Badge } from '@ecole/ui/components/badge';
import { cn } from '@ecole/ui/lib/utils';

const STEPS = [
  { key: 'schoolInfo', to: '/parametres/etablissement' },
  { key: 'academicYear', to: '/parametres/annee' },
  { key: 'classes', to: '/parametres/classes' },
  { key: 'users', to: '/parametres/utilisateurs' },
] as const;

/** « Pour bien démarrer » : les étapes du paramétrage, avec leur état. */
export function SetupChecklist({ setup }: { setup: NonNullable<DashboardSummary['setup']> }) {
  const { t } = useTranslation();
  const done = STEPS.filter((s) => setup[s.key]).length;
  if (done === STEPS.length) return null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-[18px] lg:text-[20px]">
            {t('dashboard.checklist.title')}
          </CardTitle>
          <Badge variant="info">
            {t('dashboard.checklist.progress', { done, total: STEPS.length })}
          </Badge>
        </div>
        <CardDescription>{t('dashboard.checklist.description')}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2">
        {STEPS.map(({ key, to }) => {
          const ok = setup[key];
          return (
            <Link
              key={key}
              to={to}
              className={cn(
                'flex min-h-14 items-center gap-3 rounded-lg border px-3',
                ok ? 'border-success bg-success-soft' : 'hover:bg-muted',
              )}
            >
              {ok ? (
                <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden="true" />
              ) : (
                <Circle className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
              <span className="grid flex-1">
                <span className="font-medium">{t(`dashboard.checklist.${key}`)}</span>
                {!ok && <span className="sr-only">{t('dashboard.checklist.todo')}</span>}
              </span>
              {ok && (
                <span className="text-[13px] font-medium text-success">
                  {t('dashboard.checklist.done')}
                </span>
              )}
              <ArrowRight
                className={cn('size-5 shrink-0', ok ? 'text-success' : 'text-muted-foreground')}
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </CardContent>
    </Card>
  );
}
