/** Espace insécable utilisé comme séparateur de milliers (évite les retours à la ligne). */
const NBSP = ' ';

/**
 * Vérifie qu'un montant est un entier FCFA valide (jamais de décimales).
 */
export function isValidAmount(amount: number): boolean {
  return Number.isSafeInteger(amount);
}

/** Montant sans l'unité : 150000 → « 150 000 » (pour afficher « FCFA » à part). */
export function formatAmount(amount: number): string {
  if (!isValidAmount(amount)) {
    throw new RangeError(`Montant invalide : ${amount} (entier FCFA attendu)`);
  }
  const sign = amount < 0 ? '-' : '';
  return (
    sign +
    Math.abs(amount)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, NBSP)
  );
}

/**
 * Formate un montant entier en FCFA : 150000 → « 150 000 FCFA ».
 * Lève une erreur si le montant n'est pas un entier.
 */
export function formatFcfa(amount: number): string {
  if (!isValidAmount(amount)) {
    throw new RangeError(`Montant invalide : ${amount} (entier FCFA attendu)`);
  }
  return `${formatAmount(amount)}${NBSP}FCFA`;
}
