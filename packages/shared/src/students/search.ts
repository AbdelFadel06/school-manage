/** Texte comparable : minuscules, sans accents ni espaces en trop (« Ézé  » → « eze »). */
export const searchKey = (text: string): string =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Recherche par nom, prénoms ou matricule ; chaque mot doit apparaître. */
export function matchesStudent(
  student: { lastName: string; firstNames: string; matricule: string | null },
  query: string,
): boolean {
  const haystack = searchKey(
    `${student.lastName} ${student.firstNames} ${student.matricule ?? ''}`,
  );
  return searchKey(query)
    .split(' ')
    .every((word) => haystack.includes(word));
}

/** Ordre alphabétique d'une liste de classe : nom puis prénoms, sans tenir compte des accents. */
export const compareStudents = (
  a: { lastName: string; firstNames: string },
  b: { lastName: string; firstNames: string },
): number =>
  searchKey(`${a.lastName} ${a.firstNames}`).localeCompare(
    searchKey(`${b.lastName} ${b.firstNames}`),
    'fr',
  );
