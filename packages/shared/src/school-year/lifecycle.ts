import { todayIsoDate } from '../common/dates';
import { addDays, type DateRange } from './periods';

/** Ouverture de l'année suivante par défaut : 1er août (MM-JJ, repris chaque année). */
export const DEFAULT_OPEN_DAY = '08-01';

export interface YearInfo extends DateRange {
  label: string;
}

/** « 2026-2027 » → 2026. */
export const firstYearOf = (label: string): number => Number(label.slice(0, 4));
const labelOf = (year: number) => `${year}-${year + 1}`;

/** Année du jour. Rentrée en septembre 2026 → 2026-2027, jusqu'en juillet 2027. */
export function labelForToday(today: string = todayIsoDate()): string {
  const [y, m] = today.split('-').map(Number) as [number, number];
  return labelOf(m >= 8 ? y : y - 1);
}

/** Libellé de l'année à créer après `last` (rattrape les années sans activité). */
export function nextYearLabel(last: YearInfo | null, today: string = todayIsoDate()): string {
  const current = labelForToday(today);
  if (!last) return current;
  const next = labelOf(firstYearOf(last.label) + 1);
  return current > next ? current : next;
}

/** Terminée : date de fin connue et passée. Sans date de fin, une année n'est jamais terminée. */
export const isYearEnded = (year: DateRange, today: string = todayIsoDate()): boolean =>
  year.endDate !== null && year.endDate < today;

/** Dates permises pour l'ouverture de l'année suivante : après la fin, jusqu'au 31 décembre. */
export function openDateRange(last: YearInfo): { min: string; max: string } {
  const year = firstYearOf(last.label) + 1;
  return {
    min: last.endDate ? addDays(last.endDate, 1) : `${year}-06-01`,
    max: `${year}-12-31`,
  };
}

/**
 * Jour où l'année suivante s'ouvre aux inscriptions, en mode automatique : la date choisie par
 * l'école (`openDay`, MM-JJ), ou le lendemain de la fin si l'année se termine plus tard.
 */
export function openDateFor(last: YearInfo, openDay: string): string {
  const planned = `${firstYearOf(last.label) + 1}-${openDay}`;
  const { min } = openDateRange(last);
  return planned > min ? planned : min;
}

/** Ouverture à faire : année terminée et date atteinte. Jamais sans date de fin. */
export const isOpeningDue = (
  last: YearInfo,
  openDay: string,
  today: string = todayIsoDate(),
): boolean => last.endDate !== null && openDateFor(last, openDay) <= today;

/** ENDED : terminée · ENROLLING : inscriptions ouvertes, rentrée à venir · RUNNING : en cours. */
export type YearStatus = 'ENDED' | 'ENROLLING' | 'RUNNING';

export function yearStatus(year: YearInfo, today: string = todayIsoDate()): YearStatus {
  if (isYearEnded(year, today)) return 'ENDED';
  // Rentrée pas encore connue : en septembre au plus tard, l'année est considérée commencée.
  const start = year.startDate ?? `${firstYearOf(year.label)}-09-15`;
  return today < start ? 'ENROLLING' : 'RUNNING';
}

/**
 * UPCOMING : pas commencée · EMPTY : aucune note · OPEN : notes modifiables · LOCKED : notes figées.
 * On ne verrouille qu'une période OPEN : il n'y a rien à figer avant la première note.
 */
export type PeriodStatus = 'UPCOMING' | 'EMPTY' | 'OPEN' | 'LOCKED';

export function periodStatus(
  period: { startDate: string | null; locked: boolean; hasGrades: boolean },
  today: string = todayIsoDate(),
): PeriodStatus {
  if (period.locked) return 'LOCKED';
  if (period.startDate && period.startDate > today) return 'UPCOMING';
  return period.hasGrades ? 'OPEN' : 'EMPTY';
}
