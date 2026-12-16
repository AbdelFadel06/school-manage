import { useTranslation } from 'react-i18next';
import {
  CalendarRange,
  History,
  KeyRound,
  Lock,
  LogIn,
  School,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  type LucideIcon,
} from 'lucide-react';
import type { AuditEntry } from '@ecole/shared';
import { formatDate } from '@ecole/shared';
import { Badge } from '@ecole/ui/components/badge';
import { Button } from '@ecole/ui/components/button';
import { Card } from '@ecole/ui/components/card';
import { cn } from '@ecole/ui/lib/utils';
import { EmptyState, ListError, ListSkeleton } from '@/components/list-states';
import { useAuditLog } from '@/features/access/use-access';
import { describeDetails, describeDevice } from './describe-entry';

const timeFormatter = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Africa/Porto-Novo',
});

function iconFor(action: string): { icon: LucideIcon; tone: string } {
  if (
    action === 'auth.login_failed' ||
    action === 'auth.login_blocked' ||
    action === 'auth.login_throttled' ||
    action === 'school.suspend'
  )
    return { icon: ShieldAlert, tone: 'bg-danger-soft text-danger' };
  if (action.startsWith('auth.password') || action === 'user.reset_password')
    return { icon: KeyRound, tone: 'bg-warning-soft text-warning' };
  if (action.startsWith('auth.')) return { icon: LogIn, tone: 'bg-muted text-muted-foreground' };
  if (action.startsWith('school.') || action.startsWith('platform.'))
    return { icon: School, tone: 'bg-primary-soft text-primary' };
  if (action.startsWith('year.'))
    return { icon: CalendarRange, tone: 'bg-primary-soft text-primary' };
  if (action.startsWith('period.')) return { icon: Lock, tone: 'bg-warning-soft text-warning' };
  if (action.startsWith('role.')) return { icon: ShieldCheck, tone: 'bg-info-soft text-info' };
  return { icon: UserCog, tone: 'bg-primary-soft text-primary' };
}

function AuditRow({ entry, showSchool }: { entry: AuditEntry; showSchool: boolean }) {
  const { t } = useTranslation();
  const { icon: Icon, tone } = iconFor(entry.action);
  const actor =
    entry.actor?.name ??
    (entry.action.startsWith('platform.') || entry.action === 'year.auto_create'
      ? t('audit.system')
      : t('audit.unknown'));
  const sentence = t(`audit.actions.${entry.action}`, {
    actor,
    label: entry.entityLabel ?? '—',
    defaultValue: t('audit.actions.fallback', {
      actor,
      action: entry.action,
      label: entry.entityLabel ?? '',
    }),
  });
  const details = describeDetails(entry, t);
  const device = describeDevice(entry.userAgent);

  return (
    <li className="flex gap-3 px-4 py-3">
      <span
        className={cn('mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full', tone)}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="text-[15px] leading-snug">{sentence}</p>
        {details.map((line) => (
          <p key={line} className="text-[14px] text-muted-foreground">
            {line}
          </p>
        ))}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
          <time dateTime={entry.createdAt} className="tabular">
            {timeFormatter.format(new Date(entry.createdAt))}
          </time>
          {entry.actor?.platform && <Badge variant="info">{t('audit.platformBadge')}</Badge>}
          {showSchool && entry.schoolName && <span>{entry.schoolName}</span>}
          {device && <span>{device}</span>}
          {entry.ipAddress && (
            <span className="tabular">{t('audit.ip', { ip: entry.ipAddress })}</span>
          )}
        </div>
      </div>
    </li>
  );
}

/** Journal d'audit groupé par jour, du plus récent au plus ancien, avec « Voir plus ». */
export function AuditList({ scope }: { scope: 'school' | 'platform' }) {
  const { t } = useTranslation();
  const log = useAuditLog(scope);

  if (log.isPending) return <ListSkeleton rows={6} />;
  if (log.isError) return <ListError error={log.error} onRetry={() => void log.refetch()} />;

  const entries = log.data.pages.flatMap((p) => p.entries);
  if (entries.length === 0) {
    return <EmptyState icon={History} title={t('audit.emptyTitle')} text={t('audit.emptyText')} />;
  }

  const days = new Map<string, AuditEntry[]>();
  for (const e of entries) {
    const day = formatDate(e.createdAt);
    days.set(day, [...(days.get(day) ?? []), e]);
  }

  return (
    <div className="grid gap-5">
      {[...days.entries()].map(([day, list]) => (
        <section key={day} aria-label={day} className="grid gap-2">
          <h2 className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
            {day}
          </h2>
          <Card className="py-0">
            <ul className="divide-y">
              {list.map((e) => (
                <AuditRow key={e.id} entry={e} showSchool={scope === 'platform'} />
              ))}
            </ul>
          </Card>
        </section>
      ))}
      {log.hasNextPage && (
        <Button
          variant="outline"
          className="justify-self-center"
          disabled={log.isFetchingNextPage}
          onClick={() => void log.fetchNextPage()}
        >
          {log.isFetchingNextPage ? t('common.loading') : t('audit.more')}
        </Button>
      )}
    </div>
  );
}
