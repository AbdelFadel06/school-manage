import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  formatDate,
  isIsoDate,
  openDateRange,
  YEAR_MODES,
  type AcademicYears,
  type YearModeInput,
} from '@ecole/shared';
import { Card, CardContent } from '@ecole/ui/components/card';
import { toast } from '@ecole/ui/components/sonner';
import { ChoiceTiles } from '@/components/choice-tiles';
import { DateField } from '@/components/date-field';
import { InfoDisclosure } from '@/components/info-disclosure';
import { ApiError } from '@/lib/api-client';
import { useSetYearMode } from './use-academic-years';

/** Ouverture de l'année suivante : automatique ou manuelle (enregistré dès le choix). */
export function YearModeCard({
  settings,
  disabled,
}: {
  settings: AcademicYears;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const setMode = useSetYearMode();
  // Date en cours de frappe ; null : celle enregistrée.
  const [draft, setDraft] = useState<string | null>(null);
  const mode = setMode.isPending ? setMode.variables.mode : settings.mode;
  const last = settings.years[0];
  const range = last && openDateRange(last);
  const outOfRange = (date: string) => Boolean(range && (date < range.min || date > range.max));

  const save = (input: YearModeInput) =>
    setMode.mutate(input, {
      onSuccess: () => {
        setDraft(null);
        toast.success(t('year.modeSaved'));
      },
      onError: (error) =>
        toast.error(error instanceof ApiError ? error.message : t('common.loadError')),
    });

  const changeDate = (date: string) => {
    setDraft(date);
    if (isIsoDate(date) && !outOfRange(date) && date !== settings.openDate)
      save({ mode: settings.mode, openDate: date });
  };

  return (
    <Card>
      <CardContent className="grid gap-4 px-4 sm:px-6">
        <ChoiceTiles
          legend={t('year.mode')}
          name="year-mode"
          options={YEAR_MODES.map((value) => ({ value, label: t(`year.modes.${value}`) }))}
          value={mode}
          disabled={disabled || setMode.isPending}
          onChange={(value) => save({ mode: value })}
        />
        {mode === 'AUTO' && range && settings.openDate && (
          <div className="grid gap-1.5">
            <DateField
              label={t('year.openDate')}
              value={draft ?? settings.openDate}
              min={range.min}
              max={range.max}
              readOnly={disabled}
              error={
                draft && isIsoDate(draft) && outOfRange(draft)
                  ? t('year.openDateRange', {
                      from: formatDate(range.min),
                      to: formatDate(range.max),
                    })
                  : undefined
              }
              onChange={changeDate}
            />
            {!last.endDate && (
              <p className="text-[13px] text-muted-foreground">{t('year.openNeedsEnd')}</p>
            )}
          </div>
        )}
        <InfoDisclosure summary={t('year.modeHelp')}>
          <p>{t('year.modeHelpAuto')}</p>
          <p>{t('year.modeHelpManual')}</p>
          <p>{t('year.modeHelpEnd')}</p>
        </InfoDisclosure>
      </CardContent>
    </Card>
  );
}
