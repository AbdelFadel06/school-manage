import type { FormulaNode } from './formula';
import { computeSubjectAverage } from './subject-average';

export type GradeProgressStatus = 'NO_EVALUATION' | 'INCOMPLETE' | 'COMPLETE';

export interface SheetProgress {
  evaluations: number;
  /** Cases vides : ni note ni « Abs ». */
  missing: number;
  /** Élèves dont la moyenne de la matière ne se calcule pas (type manquant, absences…). */
  withoutAverage: number;
  status: GradeProgressStatus;
}

/**
 * Avancement de la saisie d'une matière dans une classe pour une période.
 * Sans élève, rien n'est attendu : complète.
 */
export function sheetProgress(input: {
  studentIds: readonly string[];
  evaluations: ReadonlyArray<{ id: string; type: 'INTERROGATION' | 'DEVOIR' | 'COMPOSITION' }>;
  grades: ReadonlyArray<{
    evaluationId: string;
    studentId: string;
    value: number | null;
    absent: boolean;
  }>;
  /** null : formule illisible, aucune moyenne ne se calcule. */
  formula: FormulaNode | null;
}): SheetProgress {
  const { studentIds, evaluations } = input;
  if (studentIds.length === 0)
    return { evaluations: evaluations.length, missing: 0, withoutAverage: 0, status: 'COMPLETE' };
  if (evaluations.length === 0)
    return {
      evaluations: 0,
      missing: 0,
      withoutAverage: studentIds.length,
      status: 'NO_EVALUATION',
    };

  const grades = new Map(input.grades.map((g) => [`${g.evaluationId}:${g.studentId}`, g]));
  let missing = 0;
  let withoutAverage = 0;
  for (const studentId of studentIds) {
    const values = (type: string) =>
      evaluations
        .filter((e) => e.type === type)
        .map((e) => {
          const g = grades.get(`${e.id}:${studentId}`);
          if (!g || (g.value === null && !g.absent)) missing++;
          return g && !g.absent ? g.value : null;
        });
    const subject = {
      interrogations: values('INTERROGATION'),
      devoirs: values('DEVOIR'),
      compositions: values('COMPOSITION'),
    };
    if (!input.formula || !computeSubjectAverage(input.formula, subject).ok) withoutAverage++;
  }
  return {
    evaluations: evaluations.length,
    missing,
    withoutAverage,
    status: missing > 0 || withoutAverage > 0 ? 'INCOMPLETE' : 'COMPLETE',
  };
}
