import { describe, expect, it } from 'vitest';
import { BENIN_CATALOG, BENIN_SERIES } from './benin-catalog';

const allSubjectLists = BENIN_CATALOG.flatMap((c) =>
  c.levels.flatMap((l) => [l.subjects ?? [], ...Object.values(l.subjectsBySeries ?? {})]),
);

describe('catalogue béninois', () => {
  it('propose les 4 cycles dans l’ordre', () => {
    expect(BENIN_CATALOG.map((c) => c.cycle)).toEqual([
      'MATERNELLE',
      'PRIMAIRE',
      'SECONDAIRE_1',
      'SECONDAIRE_2',
    ]);
  });

  it('a des coefficients entiers entre 1 et 10', () => {
    for (const list of allSubjectLists) {
      for (const subject of list) {
        expect(Number.isInteger(subject.coefficient)).toBe(true);
        expect(subject.coefficient).toBeGreaterThanOrEqual(1);
        expect(subject.coefficient).toBeLessThanOrEqual(10);
      }
    }
  });

  it('n’a pas de matière en double dans une même liste', () => {
    for (const list of allSubjectLists) {
      expect(new Set(list.map((x) => x.name)).size).toBe(list.length);
    }
  });

  it('met le coefficient 1 partout en 6e et 5e', () => {
    const firstCycle = BENIN_CATALOG.find((c) => c.cycle === 'SECONDAIRE_1');
    for (const name of ['6e', '5e']) {
      const level = firstCycle?.levels.find((l) => l.name === name);
      expect(level?.subjects?.every((x) => x.coefficient === 1)).toBe(true);
    }
  });

  it('reprend la grille du BAC en Tle D (total 22)', () => {
    const tle = BENIN_CATALOG.find((c) => c.cycle === 'SECONDAIRE_2')?.levels.find(
      (l) => l.name === 'Tle',
    );
    const d = tle?.subjectsBySeries?.D ?? [];
    expect(d.reduce((sum, x) => sum + x.coefficient, 0)).toBe(22);
    expect(d.find((x) => x.shortName === 'SVT')?.coefficient).toBe(5);
  });

  it('ne référence que des séries connues', () => {
    const codes = new Set(BENIN_SERIES.map((x) => x.code));
    for (const cycle of BENIN_CATALOG) {
      for (const level of cycle.levels) {
        for (const code of Object.keys(level.subjectsBySeries ?? {}))
          expect(codes.has(code)).toBe(true);
      }
    }
  });
});
