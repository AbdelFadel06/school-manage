import { describe, expect, it } from 'vitest';
import { formatMatricule } from './matricule';

describe('matricule', () => {
  it('formate préfixe + numéro sur 6 chiffres', () => {
    expect(formatMatricule('CSB', 123)).toBe('CSB-000123');
    expect(formatMatricule('CSB', 1234567)).toBe('CSB-1234567');
  });

  it('refuse un préfixe ou un numéro invalide', () => {
    expect(() => formatMatricule('csb', 1)).toThrow(RangeError);
    expect(() => formatMatricule('CSB', 0)).toThrow(RangeError);
  });
});
