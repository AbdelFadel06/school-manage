import { describe, expect, it } from 'vitest';
import { parseGrade } from './parse-grade';

describe('parseGrade', () => {
  it('accepte la virgule et le point', () => {
    expect(parseGrade('12,5')).toEqual({ ok: true, value: 12.5 });
    expect(parseGrade('12.5')).toEqual({ ok: true, value: 12.5 });
    expect(parseGrade(' 15 ')).toEqual({ ok: true, value: 15 });
  });

  it('accepte les bornes 0 et 20', () => {
    expect(parseGrade('0')).toEqual({ ok: true, value: 0 });
    expect(parseGrade('20')).toEqual({ ok: true, value: 20 });
    expect(parseGrade('19,75')).toEqual({ ok: true, value: 19.75 });
  });

  it('refuse les valeurs invalides', () => {
    expect(parseGrade('')).toEqual({ ok: false, error: 'empty' });
    expect(parseGrade('abc')).toEqual({ ok: false, error: 'not_a_number' });
    expect(parseGrade('-1')).toEqual({ ok: false, error: 'not_a_number' });
    expect(parseGrade('20,5')).toEqual({ ok: false, error: 'out_of_range' });
    expect(parseGrade('12,555')).toEqual({ ok: false, error: 'too_many_decimals' });
  });
});
