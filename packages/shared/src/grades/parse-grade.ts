export const GRADE_MIN = 0;
export const GRADE_MAX = 20;

export type ParseGradeResult =
  | { ok: true; value: number }
  | { ok: false; error: 'empty' | 'not_a_number' | 'out_of_range' | 'too_many_decimals' };

/**
 * Interprète une note saisie au clavier (sur 20, deux décimales max).
 * Accepte la virgule et le point : « 12,5 » = « 12.5 ».
 */
export function parseGrade(input: string): ParseGradeResult {
  const raw = input.trim().replace(',', '.');
  if (raw === '') return { ok: false, error: 'empty' };
  if (!/^\d+(\.\d+)?$/.test(raw)) return { ok: false, error: 'not_a_number' };

  const decimals = raw.split('.')[1] ?? '';
  if (decimals.length > 2) return { ok: false, error: 'too_many_decimals' };

  const value = Number(raw);
  if (value < GRADE_MIN || value > GRADE_MAX) return { ok: false, error: 'out_of_range' };

  return { ok: true, value };
}
