import { round2 } from '../common/round';
import { evaluateFormula, type FormulaNode, type FormulaResult } from './formula';

/**
 * Notes d'un élève dans une matière pour une période, dans l'ordre des évaluations.
 * `null` = note non saisie (élève absent, non noté…) : elle est ignorée dans la moyenne.
 */
export interface SubjectGrades {
  interrogations: ReadonlyArray<number | null>;
  devoirs: ReadonlyArray<number | null>;
  compositions: ReadonlyArray<number | null>;
}

function mean(values: ReadonlyArray<number | null>): number | undefined {
  const present = values.filter((v): v is number => v !== null);
  if (present.length === 0) return undefined;
  return present.reduce((a, b) => a + b, 0) / present.length;
}

/**
 * Construit les variables de formule : I, D, C (moyennes de chaque type)
 * et I1…, D1…, C1… (notes individuelles). Une catégorie sans aucune note reste
 * indéfinie : la moyenne n'est alors pas calculable si la formule l'utilise.
 */
export function buildFormulaVariables(grades: SubjectGrades): Record<string, number | undefined> {
  const vars: Record<string, number | undefined> = {
    I: mean(grades.interrogations),
    D: mean(grades.devoirs),
    C: mean(grades.compositions),
  };
  grades.interrogations.forEach((v, i) => (vars[`I${i + 1}`] = v ?? undefined));
  grades.devoirs.forEach((v, i) => (vars[`D${i + 1}`] = v ?? undefined));
  grades.compositions.forEach((v, i) => (vars[`C${i + 1}`] = v ?? undefined));
  return vars;
}

/** Moyenne d'une matière selon la formule de l'établissement, arrondie à 2 décimales. */
export function computeSubjectAverage(formula: FormulaNode, grades: SubjectGrades): FormulaResult {
  const result = evaluateFormula(formula, buildFormulaVariables(grades));
  return result.ok ? { ok: true, value: round2(result.value) } : result;
}
