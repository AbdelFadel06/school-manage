/** Classe d'une année (niveau et série) : de quoi proposer la classe de l'année suivante. */
export interface ClassRef {
  id: string;
  levelId: string;
  seriesId: string | null;
  name: string;
}

export interface LevelRef {
  id: string;
  name: string;
  order: number;
}

/** Décision de fin d'année : passe en classe supérieure ou redouble. */
export const REENROLL_DECISIONS = ['PROMOTED', 'REPEATING'] as const;
export type ReenrollDecision = (typeof REENROLL_DECISIONS)[number];

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');

/** Niveau suivant de l'école (CM2 → 6e, 3e → 2nde) ; null après le dernier niveau. */
export function nextLevel(levels: readonly LevelRef[], levelId: string): LevelRef | null {
  const from = levels.find((l) => l.id === levelId);
  if (!from) return null;
  return (
    [...levels].filter((l) => l.order > from.order).sort((a, b) => a.order - b.order)[0] ?? null
  );
}

/**
 * Classe proposée pour la réinscription, à confirmer par l'école :
 * niveau suivant (ou le même pour un redoublant), même série, même lettre si elle existe
 * (« 6e A » → « 5e A », « 2nde C » → « 1re C »). Null si le choix n'est pas évident.
 */
export function suggestNextClass(
  from: ClassRef,
  decision: ReenrollDecision,
  levels: readonly LevelRef[],
  classrooms: readonly ClassRef[],
): string | null {
  const level = levels.find((l) => l.id === from.levelId);
  if (!level) return null;
  const target = decision === 'REPEATING' ? level : nextLevel(levels, level.id);
  if (!target) return null;
  let candidates = classrooms.filter((c) => c.levelId === target.id);
  const sameSeries = candidates.filter((c) => c.seriesId === from.seriesId);
  if (from.seriesId && sameSeries.length > 0) candidates = sameSeries;

  const name = norm(from.name);
  const suffix = name.startsWith(norm(level.name))
    ? name.slice(norm(level.name).length).trim()
    : '';
  const wanted = norm(`${target.name} ${suffix}`);
  const exact = candidates.find((c) => norm(c.name) === wanted);
  if (exact) return exact.id;
  return candidates.length === 1 ? candidates[0]!.id : null;
}
