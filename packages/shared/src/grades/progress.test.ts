import { describe, expect, it } from 'vitest';
import { parseFormula } from './formula';
import { sheetProgress } from './progress';

const formula = parseFormula('(I + 2 * D) / 3');
const evaluations = [
  { id: 'i1', type: 'INTERROGATION' as const },
  { id: 'd1', type: 'DEVOIR' as const },
];
const g = (evaluationId: string, studentId: string, value: number | null, absent = false) => ({
  evaluationId,
  studentId,
  value,
  absent,
});

describe('sheetProgress', () => {
  it('aucune évaluation', () => {
    expect(
      sheetProgress({ studentIds: ['a', 'b'], evaluations: [], grades: [], formula }),
    ).toMatchObject({ status: 'NO_EVALUATION', withoutAverage: 2 });
  });
  it('complète', () => {
    expect(
      sheetProgress({
        studentIds: ['a'],
        evaluations,
        grades: [g('i1', 'a', 12), g('d1', 'a', 14)],
        formula,
      }),
    ).toEqual({ evaluations: 2, missing: 0, withoutAverage: 0, status: 'COMPLETE' });
  });
  it('case vide et absence : comptées à part', () => {
    expect(
      sheetProgress({
        studentIds: ['a', 'b', 'c'],
        evaluations,
        grades: [
          g('i1', 'a', 12),
          g('d1', 'a', 14),
          g('i1', 'b', null, true),
          g('d1', 'b', 10),
          g('i1', 'c', 8),
          g('d1', 'c', null),
        ],
        formula,
      }),
    ).toEqual({ evaluations: 2, missing: 1, withoutAverage: 2, status: 'INCOMPLETE' });
  });
  it('sans élève : rien d’attendu', () => {
    expect(sheetProgress({ studentIds: [], evaluations: [], grades: [], formula }).status).toBe(
      'COMPLETE',
    );
  });
});
