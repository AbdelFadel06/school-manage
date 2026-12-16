import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { Lock } from 'lucide-react';
import {
  academicYearInputFor,
  addDays,
  firstYearOf,
  isIsoDate,
  periodLabel,
  PERIOD_COUNT,
  PERIOD_TYPES,
  type academicYearInputSchema,
  type AcademicYear,
  type AcademicYearInput,
} from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@ecole/ui/components/dialog';
import { toast } from '@ecole/ui/components/sonner';
import { ChoiceTiles } from '@/components/choice-tiles';
import { DateField } from '@/components/date-field';
import { InfoDisclosure } from '@/components/info-disclosure';
import { applyServerErrors } from '@/lib/form-errors';
import { useSaveYear } from './use-academic-years';

/** Veille ou lendemain d'une date ; rien si la saisie est incomplète. */
const shift = (iso: string | null | undefined, days: number) =>
  iso && isIsoDate(iso) ? addDays(iso, days) : undefined;

/** Dates d'une année et de ses périodes, toutes facultatives. Monté seulement à l'ouverture. */
export function YearDialog({ year, onClose }: { year: AcademicYear; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSaveYear(year.id);
  const [formError, setFormError] = useState('');
  const anyLocked = year.periods.some((p) => p.lockedAt);
  const typeLocked = anyLocked || year.hasEvaluations;

  const {
    control,
    handleSubmit,
    getValues,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<z.input<typeof academicYearInputSchema>, unknown, AcademicYearInput>({
    resolver: zodResolver(academicYearInputFor(year.label)),
    defaultValues: {
      startDate: year.startDate ?? '',
      endDate: year.endDate ?? '',
      periodType: year.periodType,
      periods: year.periods.map((p) => ({
        startDate: p.startDate ?? '',
        endDate: p.endDate ?? '',
      })),
    },
  });
  const [periodType, startDate, endDate, periods] = useWatch({
    control,
    name: ['periodType', 'startDate', 'endDate', 'periods'],
  });

  const isLocked = (i: number) => Boolean(year.periods[i]?.lockedAt);

  const first = firstYearOf(year.label);
  /** Dernière date connue avant la période : elle ne commence qu'après. */
  const minStart = (i: number) => {
    const known = periods
      .slice(0, i)
      .flatMap((p) => [p.startDate, p.endDate])
      .filter((d) => d && isIsoDate(d))
      .at(-1);
    return known ? shift(known, 1) : (startDate ?? undefined);
  };
  /** Laisse au moins un jour à la période suivante (qui ne bouge pas si elle est verrouillée). */
  const maxEnd = (i: number) => {
    const next = i + 1 < PERIOD_COUNT[periodType] ? periods[i + 1] : undefined;
    const limit = next && (isLocked(i + 1) ? next.startDate : next.endDate);
    return shift(limit, -1) ?? endDate ?? undefined;
  };
  /** Fin repoussée au-delà du début de la période suivante : celle-ci commence le lendemain. */
  const pushNextStart = (i: number, end: string) => {
    const next = getValues('periods')[i + 1];
    if (!next?.startDate || isLocked(i + 1) || !isIsoDate(end)) return;
    if (end >= next.startDate && (!next.endDate || end < next.endDate)) {
      setValue(`periods.${i + 1}.startDate`, addDays(end, 1), { shouldDirty: true });
      clearErrors(`periods.${i + 1}.startDate`);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await save.mutateAsync(values);
      toast.success(t('year.saved'));
      onClose();
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['startDate', 'endDate'] as const));
    }
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('year.named', { label: year.label })}</DialogTitle>
          <DialogDescription className="sr-only">{t('year.formIntro')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="grid gap-5">
          {formError && (
            <Alert variant="danger">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Controller
              control={control}
              name="startDate"
              render={({ field: { ref, value, onChange, ...field } }) => (
                <DateField
                  {...field}
                  value={value ?? ''}
                  inputRef={ref}
                  label={t('year.start')}
                  min={`${first}-07-01`}
                  max={`${first}-12-31`}
                  error={errors.startDate?.message}
                  onChange={onChange}
                />
              )}
            />
            <Controller
              control={control}
              name="endDate"
              render={({ field: { ref, value, onChange, ...field } }) => (
                <DateField
                  {...field}
                  value={value ?? ''}
                  inputRef={ref}
                  label={t('year.end')}
                  min={`${first + 1}-01-01`}
                  max={`${first + 1}-12-31`}
                  error={errors.endDate?.message}
                  onChange={onChange}
                />
              )}
            />
          </div>

          <div className="grid gap-1.5">
            <Controller
              control={control}
              name="periodType"
              render={({ field }) => (
                <ChoiceTiles
                  legend={t('year.split')}
                  name={field.name}
                  options={PERIOD_TYPES.map((value) => ({
                    value,
                    label: t(`year.types.${value}`),
                  }))}
                  value={field.value}
                  disabled={typeLocked}
                  onChange={(v) => {
                    field.onChange(v);
                    // Découpage différent : on repart de périodes sans date.
                    setValue(
                      'periods',
                      Array.from({ length: PERIOD_COUNT[v] }, () => ({
                        startDate: '',
                        endDate: '',
                      })),
                    );
                    clearErrors('periods');
                  }}
                />
              )}
            />
            {typeLocked && (
              <p className="text-[13px] text-muted-foreground">{t('year.splitLocked')}</p>
            )}
          </div>

          <div className="grid gap-4">
            {Array.from({ length: PERIOD_COUNT[periodType] }, (_, i) => {
              const locked = isLocked(i);
              const label = periodLabel(periodType, i + 1);
              return (
                <fieldset key={i} className="grid gap-2">
                  <legend className="mb-1 flex items-center gap-1.5 text-[15px] font-semibold">
                    {label}
                    {locked && (
                      <span className="inline-flex items-center gap-1 text-[13px] font-normal text-muted-foreground">
                        <Lock className="size-4" aria-hidden="true" />
                        {t('year.locked')}
                      </span>
                    )}
                  </legend>
                  <div className="grid grid-cols-2 gap-3">
                    <Controller
                      control={control}
                      name={`periods.${i}.startDate`}
                      render={({ field: { ref, value, onChange, ...field } }) => (
                        <DateField
                          {...field}
                          value={value ?? ''}
                          inputRef={ref}
                          label={t('year.from')}
                          min={minStart(i)}
                          max={periods[i]?.endDate || endDate || undefined}
                          readOnly={locked}
                          error={errors.periods?.[i]?.startDate?.message}
                          onChange={(v) => {
                            onChange(v);
                          }}
                        />
                      )}
                    />
                    <Controller
                      control={control}
                      name={`periods.${i}.endDate`}
                      render={({ field: { ref, value, onChange, ...field } }) => (
                        <DateField
                          {...field}
                          value={value ?? ''}
                          inputRef={ref}
                          label={t('year.to')}
                          min={periods[i]?.startDate || minStart(i)}
                          max={maxEnd(i)}
                          readOnly={locked}
                          error={errors.periods?.[i]?.endDate?.message}
                          onChange={(v) => {
                            onChange(v);
                            pushNextStart(i, v);
                          }}
                        />
                      )}
                    />
                  </div>
                </fieldset>
              );
            })}
          </div>

          <InfoDisclosure summary={t('year.datesHelp')}>
            <p>{t('year.datesHelpOptional')}</p>
            <p>{t('year.datesHelpPeriods')}</p>
          </InfoDisclosure>

          <Button type="submit" size="lg" disabled={save.isPending}>
            {save.isPending ? t('common.saving') : t('common.save')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
