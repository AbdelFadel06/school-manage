import { describe, expect, it } from 'vitest';
import { beninPhoneSchema, formatBeninPhone, normalizeBeninPhone } from './phone';

describe('téléphone béninois', () => {
  it('normalise les différentes saisies', () => {
    expect(normalizeBeninPhone('01 97 00 00 00')).toBe('+2290197000000');
    expect(normalizeBeninPhone('00229 01 97 00 00 00')).toBe('+2290197000000');
    expect(normalizeBeninPhone('+229 01-97-00-00-00')).toBe('+2290197000000');
  });

  it('valide le format à 10 chiffres', () => {
    expect(beninPhoneSchema.safeParse('0197000000').success).toBe(true);
    expect(beninPhoneSchema.safeParse('97000000').success).toBe(false);
    expect(beninPhoneSchema.safeParse('+33612345678').success).toBe(false);
  });
});

describe('affichage du téléphone', () => {
  it('groupe les chiffres par deux', () => {
    expect(formatBeninPhone('+2290197000001')).toBe('+229 01 97 00 00 01');
  });
  it('laisse une valeur non reconnue telle quelle', () => {
    expect(formatBeninPhone('12345')).toBe('12345');
  });
});
