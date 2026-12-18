import type { GradeProgress } from '@ecole/shared';

/** Matières à compléter. */
export const incomplete = (rows: GradeProgress['rows']) =>
  rows.filter((r) => r.status !== 'COMPLETE');
