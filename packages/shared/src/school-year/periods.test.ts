import { describe, expect, it } from 'vitest';
import { academicYearInputFor } from '../schemas/academic-year';
import { addDays, checkPeriods, periodLabel } from './periods';

const year = { startDate: '2026-09-14', endDate: '2027-06-30' };
const none = { startDate: null, endDate: null };

it('addDays passe les mois et les années', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
});

it('periodLabel', () => {
  expect(periodLabel('TRIMESTER', 1)).toBe('1er trimestre');
  expect(periodLabel('SEMESTER', 2)).toBe('2e semestre');
});

describe('checkPeriods', () => {
  it('accepte des dates inconnues, en tout ou en partie', () => {
    expect(checkPeriods(none, [none, none, none])).toEqual([]);
    expect(
      checkPeriods(year, [{ startDate: '2026-09-14', endDate: '2026-12-18' }, none, none]),
    ).toEqual([]);
  });

  it('refuse le chevauchement, même d’un seul jour ou par-dessus une période sans date', () => {
    const t1 = { startDate: '2026-09-14', endDate: '2027-01-31' };
    const late = { startDate: '2027-01-31', endDate: null };
    expect(checkPeriods(year, [t1, late])).toMatchObject([{ index: 1, field: 'startDate' }]);
    expect(checkPeriods(year, [t1, none, late])).toMatchObject([{ index: 2, field: 'startDate' }]);
  });

  it('refuse une période hors de l’année ou à l’envers', () => {
    expect(
      checkPeriods(year, [
        { startDate: '2026-09-01', endDate: '2026-08-01' },
        { startDate: '2027-02-01', endDate: '2027-07-15' },
      ]).map((i) => [i.index, i.field]),
    ).toEqual([
      [0, 'startDate'],
      [0, 'endDate'],
      [1, 'endDate'],
    ]);
  });

  it('accepte un trou entre deux périodes (congés)', () => {
    expect(
      checkPeriods(year, [
        { startDate: '2026-09-14', endDate: '2026-12-18' },
        { startDate: '2027-01-04', endDate: '2027-06-30' },
      ]),
    ).toEqual([]);
  });
});

describe('academicYearInputFor', () => {
  const schema = academicYearInputFor('2026-2027');
  const empty = { ...none, periodType: 'TRIMESTER', periods: [none, none, none] };

  it('accepte une année sans date ; une case vide devient null', () => {
    const parsed = schema.parse({ ...empty, startDate: '' });
    expect(parsed.startDate).toBeNull();
  });

  it('exige le bon nombre de périodes', () => {
    expect(schema.safeParse({ ...empty, periodType: 'SEMESTER' }).success).toBe(false);
  });

  it('refuse une date impossible ou hors de l’année du libellé', () => {
    for (const bad of [
      { startDate: '2026-02-31' },
      { startDate: '2027-09-14' },
      { endDate: '2028-06-30' },
    ])
      expect(schema.safeParse({ ...empty, ...bad }).success).toBe(false);
    expect(schema.safeParse({ ...empty, ...year }).success).toBe(true);
  });
});
