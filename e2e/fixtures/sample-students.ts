/**
 * Jeu d'essai pour l'import : élèves fictifs (noms courants au Bénin), quelques erreurs
 * volontaires pour vérifier les refus. Classes attendues : 6e A, 6e B, 5e A.
 */
const LAST = [
  'AGOSSOU',
  'HOUNSOU',
  'DOSSOU',
  'AHOUANSOU',
  'KPADONOU',
  'ZINSOU',
  'TOGBE',
  'ADJOVI',
  'GBAGUIDI',
  'SOGLO',
  'ASSOGBA',
  'HOUNKPATIN',
  'BIO',
  'SANNI',
  'IDRISSOU',
  'OROU',
  'KOUTON',
  'AKPLOGAN',
  'DEGBEY',
  'ALLADAYE',
];
const BOYS = [
  'Koffi',
  'Kodjo',
  'Comlan',
  'Sènan',
  'Mahougnon',
  'Fiacre',
  'Rodrigue',
  'Ismaël',
  'Gildas',
  'Romaric',
];
const GIRLS = [
  'Awa',
  'Afi',
  'Sènami',
  'Grâce',
  'Bénédicta',
  'Fifamè',
  'Aïcha',
  'Prudence',
  'Edwige',
  'Nafissatou',
];
const PLACES = [
  'Cotonou',
  'Porto-Novo',
  'Abomey-Calavi',
  'Parakou',
  'Bohicon',
  'Ouidah',
  'Lokossa',
  'Natitingou',
];
const CLASSES = ['6e A', '6e B', '5e A'];

export const SAMPLE_HEADER = [
  'Nom',
  'Prénoms',
  'Sexe',
  'Date de naissance',
  'Lieu de naissance',
  'Classe',
  'Nom du parent',
  'Téléphone du parent',
  'Lien',
  'Nationalité',
  'NPI',
  'École d’origine',
  'Redoublant',
];

/** `count` élèves valides, puis 4 lignes à refuser. Déterministe. */
export function sampleStudents(count = 60): string[][] {
  const rows: string[][] = [];
  for (let i = 0; i < count; i++) {
    const girl = i % 2 === 1;
    const last = LAST[i % LAST.length]!;
    const first = (girl ? GIRLS : BOYS)[(i * 7) % 10]!;
    const second = (girl ? GIRLS : BOYS)[(i * 3 + 1) % 10]!;
    const classroom = CLASSES[i % CLASSES.length]!;
    const year = classroom.startsWith('6e') ? 2014 : 2013;
    const day = String((i % 28) + 1).padStart(2, '0');
    const month = String((i % 12) + 1).padStart(2, '0');
    const phone = `01 9${i % 10} ${String(10 + (i % 90)).padStart(2, '0')} ${String(20 + i).slice(-2)} ${String(i).padStart(2, '0')}`;
    rows.push([
      last,
      first === second ? first : `${first} ${second}`,
      girl ? 'F' : 'M',
      `${day}/${month}/${year}`,
      PLACES[i % PLACES.length]!,
      classroom,
      `${last} ${i % 3 === 0 ? 'Mathieu' : 'Rosine'}`,
      // Quelques anciens numéros à 8 chiffres : reçoivent le 01 à l'import.
      i % 5 === 0 ? phone.replace(/^01 /, '') : phone,
      i % 3 === 0 ? 'Père' : 'Mère',
      'Béninoise',
      i % 4 === 0 ? String(1_000_000_000 + i * 7919) : '',
      i % 6 === 0 ? 'EPP Zogbo' : '',
      i % 9 === 0 ? 'Oui' : 'Non',
    ]);
  }
  // Lignes à refuser
  rows.push([
    'TCHIBOZO',
    'Marius',
    'X',
    '12/05/2014',
    'Cotonou',
    '6e A',
    'TCHIBOZO Paul',
    '01 97 11 22 33',
    'Père',
    '',
    '',
    '',
    '',
  ]);
  rows.push([
    'HOUNGBEDJI',
    'Inès',
    'F',
    '31/02/2014',
    'Ouidah',
    '6e A',
    'HOUNGBEDJI Ange',
    '01 96 11 22 33',
    'Mère',
    '',
    '',
    '',
    '',
  ]);
  rows.push([
    'AFFO',
    'Yacoubou',
    'M',
    '03/04/2013',
    'Djougou',
    'CM2 Z',
    'AFFO Bello',
    '01 95 11 22 33',
    'Père',
    '',
    '',
    '',
    '',
  ]);
  rows.push([
    'KIKI',
    'Chantal',
    'F',
    '09/09/2014',
    'Allada',
    '6e B',
    'KIKI Marc',
    '123',
    'Père',
    '',
    '',
    '',
    '',
  ]);
  return [SAMPLE_HEADER, ...rows];
}
