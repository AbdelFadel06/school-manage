import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GRADE_FORMULA,
  evaluateFormula,
  formulaVariables,
  parseFormula,
  validateFormula,
} from './formula';

const run = (formula: string, vars: Record<string, number | undefined>) =>
  evaluateFormula(parseFormula(formula), vars);

describe('formules de moyenne', () => {
  it('calcule la formule par défaut (I + 2 × D) / 3', () => {
    expect(run(DEFAULT_GRADE_FORMULA, { I: 12, D: 12 })).toEqual({ ok: true, value: 12 });
  });

  it("calcule la formule de l'école avec I, D et C", () => {
    expect(run('(I + D + C) / 3', { I: 12, D: 9, C: 15 })).toEqual({ ok: true, value: 12 });
  });

  it('respecte la priorité des opérateurs et les parenthèses', () => {
    expect(run('I + 2 * C', { I: 10, C: 5 })).toEqual({ ok: true, value: 20 });
    expect(run('(I + 2 * C) / 3', { I: 12, C: 15 })).toEqual({ ok: true, value: 14 });
  });

  it('accepte la virgule décimale, le signe × et les minuscules', () => {
    expect(run('i × 0,4 + c × 0,6', { I: 10, C: 20 })).toEqual({ ok: true, value: 16 });
  });

  it('gère les notes individuelles et les fonctions MOY, MIN, MAX', () => {
    expect(run('MOY(D1; D2; D3)', { D1: 9, D2: 12, D3: 15 })).toEqual({ ok: true, value: 12 });
    expect(run('MAX(C1, C2)', { C1: 9, C2: 12 })).toEqual({ ok: true, value: 12 });
  });

  it('signale les notes manquantes au lieu de mettre 0', () => {
    expect(run('(I + D + C) / 3', { I: 12, D: 10 })).toEqual({
      ok: false,
      reason: 'missing',
      missing: ['C'],
    });
  });

  it('liste les variables utilisées', () => {
    expect(formulaVariables(parseFormula('(I + D + D) / 3'))).toEqual(['I', 'D']);
  });

  it('refuse les formules invalides avec un message clair', () => {
    expect(validateFormula('')).toEqual({ ok: false, message: 'La formule est vide' });
    expect(validateFormula('(I + D')).toMatchObject({ ok: false });
    expect(validateFormula('I + X')).toEqual({ ok: false, message: 'Variable inconnue « X »' });
    expect(validateFormula('MI + D')).toEqual({ ok: false, message: 'Variable inconnue « MI »' });
    expect(validateFormula('alert(1)')).toEqual({
      ok: false,
      message: 'Fonction inconnue « ALERT »',
    });
    expect(validateFormula('I; D')).toMatchObject({ ok: false });
    expect(validateFormula('12')).toEqual({
      ok: false,
      message: 'La formule doit utiliser au moins une note',
    });
  });

  it('refuse un résultat hors de 0–20 et propose les parenthèses oubliées', () => {
    expect(validateFormula('I + D + C / 3')).toEqual({
      ok: false,
      message:
        'Avec toutes les notes à 10, la formule donne 23,33 : le résultat doit rester entre 0 et 20. Ajoutez des parenthèses, par exemple « (I + D + C) / 3 ».',
    });
    expect(validateFormula('I / (D - D)')).toEqual({
      ok: false,
      message: 'La formule contient une division par zéro',
    });
  });

  it('accepte une formule correcte', () => {
    expect(validateFormula('(I + 2*C) / 3')).toEqual({ ok: true, variables: ['I', 'C'] });
  });
});
