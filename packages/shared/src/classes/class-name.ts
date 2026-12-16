/**
 * Nom proposé pour une nouvelle classe : « 6e A », puis « 6e B »… ; au 2nd cycle, la série
 * puis un numéro : « Tle D », « Tle D2 »… L'école peut le changer.
 */
export function suggestClassName(
  level: string,
  seriesCode: string | null,
  taken: readonly string[],
): string {
  const used = new Set(taken.map((n) => n.trim().toLocaleLowerCase('fr')));
  const base = seriesCode ? `${level} ${seriesCode}` : level;
  for (let i = 0; i < 26; i++) {
    const name = seriesCode
      ? i === 0
        ? base
        : `${base}${/\d$/.test(base) ? '-' : ''}${i + 1}`
      : `${base} ${String.fromCharCode(65 + i)}`;
    if (!used.has(name.toLocaleLowerCase('fr'))) return name;
  }
  return base;
}
