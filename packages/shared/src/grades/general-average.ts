import { round2 } from '../common/round';

export interface WeightedSubjectAverage {
  average: number | null; // null = moyenne non calculable (notes manquantes)
  coefficient: number;
}

/**
 * Moyenne générale = Σ(moyenne matière × coefficient) / Σ(coefficients).
 * Les matières sans moyenne sont exclues des deux sommes.
 * Renvoie null si aucune matière n'a de moyenne.
 */
export function computeGeneralAverage(
  subjects: ReadonlyArray<WeightedSubjectAverage>,
): number | null {
  let weighted = 0;
  let coefficients = 0;
  for (const { average, coefficient } of subjects) {
    if (average === null || coefficient <= 0) continue;
    weighted += average * coefficient;
    coefficients += coefficient;
  }
  if (coefficients === 0) return null;
  return round2(weighted / coefficients);
}
