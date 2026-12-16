import type { PeriodType } from '../schemas/school';

/** Dates AAAA-MM-JJ (elles se comparent comme du texte) ; null = pas encore connue. */
export interface DateRange {
  startDate: string | null;
  endDate: string | null;
}

export const PERIOD_COUNT: Record<PeriodType, number> = { TRIMESTER: 3, SEMESTER: 2 };

/** « 1er trimestre », « 2e semestre »… */
export function periodLabel(type: PeriodType, index: number): string {
  return `${index === 1 ? '1er' : `${index}e`} ${type === 'TRIMESTER' ? 'trimestre' : 'semestre'}`;
}

/** Date décalée de quelques jours (« la veille » : -1, « le lendemain » : 1). */
export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export interface PeriodIssue {
  index: number;
  field: 'startDate' | 'endDate';
  message: string;
}

/**
 * Périodes dans l'année, dans l'ordre, sans chevauchement. Seules les dates connues
 * sont contrôlées ; un trou entre deux périodes est permis (congés).
 */
export function checkPeriods(year: DateRange, periods: readonly DateRange[]): PeriodIssue[] {
  const issues: PeriodIssue[] = [];
  let previous: string | null = null; // dernière date connue des périodes précédentes
  periods.forEach((p, index) => {
    const add = (field: PeriodIssue['field'], message: string) =>
      issues.push({ index, field, message });
    const { startDate: start, endDate: end } = p;

    if (start && year.startDate && start < year.startDate) add('startDate', 'Avant la rentrée');
    else if (start && previous && start <= previous)
      add('startDate', 'Chevauche la période précédente');

    if (start && end && end < start) add('endDate', 'La fin doit être après le début');
    else if (!start && end && previous && end <= previous)
      add('endDate', 'Chevauche la période précédente');
    else if (end && year.endDate && end > year.endDate) add('endDate', 'Après la fin de l’année');

    previous = end ?? start ?? previous;
  });
  return issues;
}
