/** Champ numérique facultatif : vide → null, texte non numérique → NaN (refusé par Zod). */
export const optionalNumber = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text === '' ? null : Number(text);
};
