import { describe, expect, it } from 'vitest';
import { programInputSchema } from '../schemas/classes';
import { suggestClassName } from './class-name';

describe('suggestClassName', () => {
  it.each([
    ['6e', null, [], '6e A'],
    ['6e', null, ['6E a', '6e B'], '6e C'],
    ['Tle', 'D', [], 'Tle D'],
    ['Tle', 'D', ['Tle D'], 'Tle D2'],
    ['2nde', 'A1', ['2nde A1'], '2nde A1-2'],
  ] as const)('%s %s %j → %s', (level, series, taken, expected) =>
    expect(suggestClassName(level, series, taken)).toBe(expected),
  );
});

describe('programInputSchema', () => {
  const program = (subjects: unknown[]) =>
    programInputSchema.safeParse({
      levelId: '0191b4d0-0000-7000-8000-000000000000',
      seriesId: null,
      subjects,
    }).success;

  it('refuse un doublon, même avec d’autres majuscules', () => {
    expect(program([{ name: 'Maths', coefficient: 3 }])).toBe(true);
    expect(
      program([
        { name: 'Maths', coefficient: 3 },
        { name: ' maths ', coefficient: 2 },
      ]),
    ).toBe(false);
  });

  it('coefficient entier de 1 à 10', () => {
    for (const coefficient of [0, 1.5, 11])
      expect(program([{ name: 'Maths', coefficient }])).toBe(false);
  });
});
