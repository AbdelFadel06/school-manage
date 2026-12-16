/** Préfixe de matricule de l'école : 2 à 6 lettres majuscules ou chiffres (ex. « CSB »). */
export const MATRICULE_PREFIX_REGEX = /^[A-Z0-9]{2,6}$/;

/**
 * Matricule : préfixe école + numéro continu sur 6 chiffres (« CSB-000123 »).
 * Le numéro vient d'un compteur serveur : un élève inscrit hors ligne reçoit
 * son matricule à la synchronisation.
 */
export function formatMatricule(prefix: string, sequence: number, width = 6): string {
  if (!MATRICULE_PREFIX_REGEX.test(prefix)) {
    throw new RangeError(`Préfixe de matricule invalide : « ${prefix} »`);
  }
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new RangeError(`Numéro de matricule invalide : ${sequence}`);
  }
  return `${prefix}-${String(sequence).padStart(width, '0')}`;
}
