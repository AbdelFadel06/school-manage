export interface RankInput {
  id: string;
  average: number | null;
}

export interface RankResult {
  id: string;
  rank: number | null; // null = non classé (pas de moyenne)
  tied: boolean;
}

/**
 * Classement avec ex aequo (rang « olympique ») : 1er, 2e ex., 2e ex., 4e.
 * Les moyennes doivent déjà être arrondies (deux élèves affichés à 12,50 sont ex aequo).
 * L'ordre d'entrée est conservé dans le résultat.
 */
export function computeRanks(inputs: ReadonlyArray<RankInput>): RankResult[] {
  const ranked = inputs
    .filter((s): s is { id: string; average: number } => s.average !== null)
    .sort((a, b) => b.average - a.average);

  const counts = new Map<number, number>();
  for (const s of ranked) counts.set(s.average, (counts.get(s.average) ?? 0) + 1);

  const rankByAverage = new Map<number, number>();
  ranked.forEach((s, index) => {
    if (!rankByAverage.has(s.average)) rankByAverage.set(s.average, index + 1);
  });

  return inputs.map(({ id, average }) =>
    average === null
      ? { id, rank: null, tied: false }
      : { id, rank: rankByAverage.get(average) ?? null, tied: (counts.get(average) ?? 0) > 1 },
  );
}

/** Libellé du rang : « 1er », « 2e », « 2e ex. ». */
export function formatRank(rank: number, tied: boolean): string {
  const base = rank === 1 ? '1er' : `${rank}e`;
  return tied ? `${base} ex.` : base;
}
