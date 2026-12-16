import { describe, expect, it } from 'vitest';
import { nextLevel, suggestNextClass, type ClassRef, type LevelRef } from './next-class';

const levels: LevelRef[] = [
  { id: 'cm2', name: 'CM2', order: 15 },
  { id: '6e', name: '6e', order: 20 },
  { id: '5e', name: '5e', order: 21 },
  { id: '3e', name: '3e', order: 23 },
  { id: '2nde', name: '2nde', order: 30 },
  { id: '1re', name: '1re', order: 31 },
  { id: 'tle', name: 'Tle', order: 32 },
];
const c = (
  id: string,
  levelId: string,
  name: string,
  seriesId: string | null = null,
): ClassRef => ({
  id,
  levelId,
  seriesId,
  name,
});
const next = [
  c('6a', '6e', '6e A'),
  c('5a', '5e', '5e A'),
  c('5b', '5e', '5e B'),
  c('2a', '2nde', '2nde A1', 'A1'),
  c('2c', '2nde', '2nde C', 'C'),
  c('1c', '1re', '1re C', 'C'),
  c('1d', '1re', '1re D', 'D'),
];

describe('nextLevel', () => {
  it('suit l’ordre des niveaux de l’école, même avec des trous', () => {
    expect(nextLevel(levels, 'cm2')?.name).toBe('6e');
    expect(nextLevel(levels, '5e')?.name).toBe('3e');
    expect(nextLevel(levels, 'tle')).toBeNull();
  });
});

describe('suggestNextClass', () => {
  it('passe : niveau suivant, même lettre', () => {
    expect(suggestNextClass(c('x', '6e', '6e B'), 'PROMOTED', levels, next)).toBe('5b');
    expect(suggestNextClass(c('x', '6e', '6e a'), 'PROMOTED', levels, next)).toBe('5a');
  });
  it('redouble : même niveau', () => {
    expect(suggestNextClass(c('x', '6e', '6e A'), 'REPEATING', levels, next)).toBe('6a');
  });
  it('2nd cycle : même série', () => {
    expect(suggestNextClass(c('x', '2nde', '2nde C', 'C'), 'PROMOTED', levels, next)).toBe('1c');
  });
  it('rien d’évident : pas de proposition', () => {
    // 3e → 2nde : la série se choisit.
    expect(suggestNextClass(c('x', '3e', '3e A'), 'PROMOTED', levels, next)).toBeNull();
    // 6e C → 5e A ou 5e B ?
    expect(suggestNextClass(c('x', '6e', '6e C'), 'PROMOTED', levels, next)).toBeNull();
    // Tle : fin du secondaire.
    expect(suggestNextClass(c('x', 'tle', 'Tle D'), 'PROMOTED', levels, next)).toBeNull();
  });
  it('une seule classe au niveau suivant : proposée', () => {
    expect(suggestNextClass(c('x', 'cm2', 'CM2'), 'PROMOTED', levels, next)).toBe('6a');
  });
});
