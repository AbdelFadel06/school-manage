import { isIsoDate, maskFrenchDate, parseFrenchDate } from './dates';
import { describe, expect, it } from 'vitest';
import { formatDate, todayIsoDate } from './dates';

describe('dates', () => {
  it('affiche JJ/MM/AAAA', () => {
    expect(formatDate('2026-10-05T10:00:00Z')).toBe('05/10/2026');
  });

  it('utilise le fuseau de Porto-Novo (UTC+1)', () => {
    // 23 h 30 UTC le 31/12 = 0 h 30 le 01/01 à Porto-Novo
    expect(todayIsoDate(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
  });
});

describe('saisie JJ/MM/AAAA', () => {
  it('lit une date française', () => {
    expect(parseFrenchDate('21/09/2026')).toBe('2026-09-21');
    expect(parseFrenchDate('1/9/2026')).toBe('2026-09-01');
    expect(parseFrenchDate('09/21/2026')).toBeNull(); // format américain
    expect(parseFrenchDate('31/02/2026')).toBeNull();
    expect(parseFrenchDate('21/09/20')).toBeNull();
    expect(isIsoDate('2026-02-31')).toBe(false);
  });

  it('place les barres pendant la frappe, sans gêner l’effacement', () => {
    let shown = '';
    for (const key of '21092026') shown = maskFrenchDate(shown + key);
    expect(shown).toBe('21/09/2026');
    expect(maskFrenchDate('21/')).toBe('21/');
    expect(maskFrenchDate('21')).toBe('21');
    expect(maskFrenchDate('21092026')).toBe('21/09/2026');
  });
});
