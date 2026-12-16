/**
 * Arrondit à 2 décimales (arrondi au plus proche, 0,005 → 0,01).
 * Le petit epsilon corrige les erreurs de représentation binaire (ex. 1.005).
 */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
