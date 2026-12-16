export interface MentionThreshold {
  min: number; // moyenne minimale incluse
  label: string;
}

/** Seuils par défaut — provisoires, paramétrables par établissement. */
export const DEFAULT_MENTION_THRESHOLDS: readonly MentionThreshold[] = [
  { min: 16, label: 'Très bien' },
  { min: 14, label: 'Bien' },
  { min: 12, label: 'Assez bien' },
  { min: 10, label: 'Passable' },
  { min: 0, label: 'Insuffisant' },
];

/** Mention correspondant à une moyenne, selon les seuils de l'établissement. */
export function getMention(
  average: number,
  thresholds: ReadonlyArray<MentionThreshold> = DEFAULT_MENTION_THRESHOLDS,
): string | null {
  const sorted = [...thresholds].sort((a, b) => b.min - a.min);
  return sorted.find((t) => average >= t.min)?.label ?? null;
}
