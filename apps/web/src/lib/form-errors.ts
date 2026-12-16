import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './api-client';

/**
 * Affiche sous chaque champ les erreurs renvoyées par l'API.
 * Renvoie le message général à afficher au-dessus du formulaire (ou null).
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): string {
  if (!(error instanceof ApiError)) return 'Une erreur est survenue';
  let unmatched = false;
  for (const [field, message] of Object.entries(error.fieldErrors)) {
    if ((fields as readonly string[]).includes(field)) setError(field as Path<T>, { message });
    else unmatched = true;
  }
  return Object.keys(error.fieldErrors).length > 0 && !unmatched ? '' : error.message;
}
