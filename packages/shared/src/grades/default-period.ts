import { todayIsoDate } from '../common/dates';

/**
 * Période proposée à l'ouverture de la saisie : la dernière commencée et non verrouillée,
 * sinon la première non verrouillée, sinon la dernière.
 */
export function defaultPeriodId(
  periods: ReadonlyArray<{ id: string; startDate: string | null; locked: boolean }>,
  today: string = todayIsoDate(),
): string | null {
  const open = periods.filter((p) => !p.locked);
  const started = open.filter((p) => p.startDate !== null && p.startDate <= today);
  return (started.at(-1) ?? open[0] ?? periods.at(-1))?.id ?? null;
}
