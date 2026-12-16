import { describe, expect, it } from 'vitest';
import {
  isOpeningDue,
  isYearEnded,
  labelForToday,
  nextYearLabel,
  openDateFor,
  periodStatus,
  yearStatus,
} from './lifecycle';

const y26 = { label: '2026-2027', startDate: '2026-09-14', endDate: '2027-07-09' };
const undated = { label: '2027-2028', startDate: null, endDate: null };

describe('libellé', () => {
  it.each([
    ['2026-09-20', '2026-2027'],
    ['2026-12-11', '2026-2027'],
    ['2027-07-31', '2026-2027'],
    ['2027-08-01', '2027-2028'],
  ])('le %s : %s', (today, label) => expect(labelForToday(today)).toBe(label));

  it('année suivante, avec rattrapage', () => {
    expect(nextYearLabel(null, '2026-12-11')).toBe('2026-2027');
    expect(nextYearLabel(y26, '2027-07-20')).toBe('2027-2028');
    expect(nextYearLabel(y26, '2029-10-01')).toBe('2029-2030');
  });
});

describe('fin et ouverture', () => {
  it('terminée le lendemain du dernier jour ; jamais sans date de fin', () => {
    expect(isYearEnded(y26, '2027-07-09')).toBe(false);
    expect(isYearEnded(y26, '2027-07-10')).toBe(true);
    expect(isYearEnded(undated, '2030-01-01')).toBe(false);
  });

  it('s’ouvre à la date choisie, jamais avant la fin de l’année', () => {
    expect(openDateFor(y26, '08-16')).toBe('2027-08-16');
    expect(openDateFor({ ...y26, endDate: '2027-08-20' }, '08-16')).toBe('2027-08-21');
    expect(isOpeningDue(y26, '08-16', '2027-08-15')).toBe(false);
    expect(isOpeningDue(y26, '08-16', '2027-08-16')).toBe(true);
    expect(isOpeningDue(undated, '08-16', '2030-01-01')).toBe(false);
  });
});

describe('yearStatus', () => {
  it('inscriptions → en cours → terminée', () => {
    expect(yearStatus(undated, '2027-08-05')).toBe('ENROLLING');
    expect(yearStatus(undated, '2027-10-01')).toBe('RUNNING');
    expect(yearStatus(y26, '2026-09-13')).toBe('ENROLLING');
    expect(yearStatus(y26, '2026-09-14')).toBe('RUNNING');
    expect(yearStatus(y26, '2027-07-10')).toBe('ENDED');
  });
});

describe('periodStatus', () => {
  const p = { startDate: '2027-01-04', locked: false, hasGrades: false };
  it('à venir → sans note → ouverte → verrouillée', () => {
    expect(periodStatus(p, '2026-12-11')).toBe('UPCOMING');
    expect(periodStatus(p, '2027-01-04')).toBe('EMPTY');
    expect(periodStatus({ ...p, hasGrades: true }, '2027-01-04')).toBe('OPEN');
    expect(periodStatus({ ...p, locked: true }, '2027-04-01')).toBe('LOCKED');
    expect(periodStatus({ ...p, startDate: null }, '2026-12-11')).toBe('EMPTY');
  });
});
