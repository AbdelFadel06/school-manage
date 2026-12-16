import { z } from 'zod';

/**
 * Numéro béninois au format international.
 * Depuis le 30/11/2024, les numéros comptent 10 chiffres et commencent par « 01 » :
 * +229 01 XX XX XX XX.
 */
export const BENIN_PHONE_REGEX = /^\+22901\d{8}$/;

/** Nettoie une saisie (espaces, tirets, préfixe 00229 ou absent) vers le format +22901XXXXXXXX. */
export function normalizeBeninPhone(input: string): string {
  let digits = input.replace(/[\s.\-()]/g, '');
  if (digits.startsWith('00229')) digits = `+229${digits.slice(5)}`;
  else if (digits.startsWith('229')) digits = `+${digits}`;
  else if (!digits.startsWith('+')) digits = `+229${digits}`;
  return digits;
}

export const beninPhoneSchema = z
  .string()
  .transform(normalizeBeninPhone)
  .pipe(z.string().regex(BENIN_PHONE_REGEX, 'Numéro invalide (format +229 01 XX XX XX XX)'));

/** Affichage lisible : « +2290197000001 » → « +229 01 97 00 00 01 ». Autre valeur : inchangée. */
export function formatBeninPhone(phone: string): string {
  if (!BENIN_PHONE_REGEX.test(phone)) return phone;
  return `+229 ${phone.slice(4).replace(/(\d{2})(?=\d)/g, '$1 ')}`;
}
