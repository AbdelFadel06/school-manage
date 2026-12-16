import { useTranslation } from 'react-i18next';
import { Lock, LockOpen, Pencil, TriangleAlert } from 'lucide-react';
import {
  formatDate,
  periodStatus,
  todayIsoDate,
  yearStatus,
  type AcademicPeriod,
  type AcademicYear,
  type DateRange,
} from '@ecole/shared';
import { Badge } from '@ecole/ui/components/badge';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent } from '@ecole/ui/components/card';

const STATUS_VARIANT = { RUNNING: 'success', ENROLLING: 'info', ENDED: 'outline' } as const;
const PERIOD_VARIANT = {
  UPCOMING: 'outline',
  EMPTY: 'outline',
  OPEN: 'success',
  LOCKED: 'warning',
} as const;

/** Une année : ses dates, ses périodes et leur verrouillage. */
export function YearCard({
  year,
  disabled,
  onEdit,
  onLock,
  onUnlock,
}: {
  year: AcademicYear;
  /** Hors ligne : lecture seule. */
  disabled: boolean;
  onEdit: () => void;
  onLock: (period: AcademicPeriod) => void;
  onUnlock: (period: AcademicPeriod) => void;
}) {
  const { t } = useTranslation();
  const today = todayIsoDate();
  const status = yearStatus(year);
  const range = ({ startDate: from, endDate: to }: DateRange) =>
    from && to
      ? t('year.range', { from: formatDate(from), to: formatDate(to) })
      : from
        ? t('year.rangeFrom', { from: formatDate(from) })
        : to
          ? t('year.rangeTo', { to: formatDate(to) })
          : t('year.rangeUnknown');

  return (
    <Card>
      <CardContent className="grid gap-4 px-4 sm:px-6">
        <div className="grid grid-cols-[1fr_auto] items-center gap-3">
          <div className="grid gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] leading-tight font-semibold tabular-nums lg:text-[20px]">
                {year.label}
              </h2>
              <Badge variant={STATUS_VARIANT[status]}>{t(`year.status.${status}`)}</Badge>
            </div>
            <p className="text-[14px] text-muted-foreground tabular-nums">{range(year)}</p>
          </div>
          <Button variant="outline" disabled={disabled} onClick={onEdit}>
            <Pencil aria-hidden="true" />
            {t('common.edit')}
          </Button>
        </div>

        {status === 'RUNNING' && !(year.startDate && year.endDate) && (
          <p className="flex items-center gap-2 text-[14px] font-medium text-warning">
            <TriangleAlert className="size-5 shrink-0" aria-hidden="true" />
            {t('year.checkDates')}
          </p>
        )}

        <ul className="divide-y rounded-lg border">
          {year.periods.map((p) => {
            const state = periodStatus({ ...p, locked: p.lockedAt !== null });
            return (
              <li
                key={p.id}
                className="grid gap-3 p-3 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-4"
              >
                <div className="grid gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{p.label}</span>
                    <Badge variant={PERIOD_VARIANT[state]}>
                      {state === 'LOCKED' && <Lock aria-hidden="true" />}
                      {t(`year.periodStatus.${state}`)}
                    </Badge>
                    {p.startDate && p.endDate && p.startDate <= today && today <= p.endDate && (
                      <Badge variant="info">{t('year.now')}</Badge>
                    )}
                  </div>
                  <p className="text-[14px] text-muted-foreground tabular-nums">{range(p)}</p>
                  {p.lockedAt && p.lockedByName && (
                    <p className="text-[13px] text-muted-foreground">
                      {t('year.lockedBy', { name: p.lockedByName, date: formatDate(p.lockedAt) })}
                    </p>
                  )}
                </div>
                {(state === 'OPEN' || state === 'LOCKED') && (
                  <Button
                    variant="outline"
                    className="w-full sm:w-44"
                    disabled={disabled}
                    aria-label={t(p.lockedAt ? 'year.unlockPeriod' : 'year.lockPeriod', {
                      label: p.label,
                    })}
                    onClick={() => (p.lockedAt ? onUnlock(p) : onLock(p))}
                  >
                    {p.lockedAt ? <LockOpen aria-hidden="true" /> : <Lock aria-hidden="true" />}
                    {p.lockedAt ? t('year.unlock') : t('year.lock')}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
