import { describe, expect, it } from 'vitest';
import {
  mapImportHeaders,
  parseCsv,
  parseImportDate,
  parseImportPhone,
  parseImportRows,
  parseImportSex,
  type ImportCell,
} from './import';

let n = 0;
const context = {
  classrooms: [
    { id: '0191b4d0-0000-7000-8000-0000000000a1', name: '6e A' },
    { id: '0191b4d0-0000-7000-8000-0000000000b1', name: 'CM2' },
  ],
  existing: [
    { lastName: 'HOUNSOU', firstNames: 'Marc', birthDate: '2014-01-10', matricule: 'CSB-000007' },
  ],
  newId: () => `0191b4d0-0000-7000-8000-${String(++n).padStart(12, '0')}`,
};
const HEADER = [
  'NOM',
  'Prénoms',
  'Sexe',
  'Date de naissance',
  'Lieu de naissance',
  'Classe',
  'Nom du parent',
  'Téléphone du parent',
  'Redoublant',
];
const row = (over: Partial<Record<number, ImportCell>> = {}): ImportCell[] => {
  const base: ImportCell[] = [
    'agossou',
    'Éric',
    'M',
    '02/03/2015',
    'Cotonou',
    '6e a',
    'Awa Agossou',
    '97000001',
    '',
  ];
  return base.map((v, i) => (i in over ? over[i] : v));
};

describe('mapImportHeaders', () => {
  it('reconnaît les variantes (accents, majuscules, synonymes)', () => {
    const { columns, missing } = mapImportHeaders([
      'Nom',
      'PRENOMS',
      'Genre',
      'Né(e) le',
      'Né(e) à',
      'Classe',
      'Parent / Tuteur',
      'Tél.',
    ]);
    expect(missing).toEqual([]);
    expect(columns.birthPlace).toBe(4);
    expect(columns.guardianPhone).toBe(7);
  });
  it('signale les colonnes obligatoires absentes', () => {
    expect(mapImportHeaders(['Nom', 'Prénoms']).missing).toContain('birthDate');
  });
});

describe('conversions', () => {
  it('dates : Excel, série, JJ/MM/AAAA, ISO', () => {
    expect(parseImportDate(new Date(Date.UTC(2015, 2, 2)))).toBe('2015-03-02');
    expect(parseImportDate(42065)).toBe('2015-03-02');
    expect(parseImportDate('2/3/2015')).toBe('2015-03-02');
    expect(parseImportDate('02-03-2015')).toBe('2015-03-02');
    expect(parseImportDate('2015-03-02')).toBe('2015-03-02');
    expect(parseImportDate('mars 2015')).toBe('mars 2015');
  });
  it('sexe', () => {
    expect(parseImportSex('Masculin')).toBe('M');
    expect(parseImportSex('fille')).toBe('F');
    expect(parseImportSex('?')).toBe('');
  });
  it('téléphones : ancien numéro à 8 chiffres, 0 perdu par Excel', () => {
    expect(parseImportPhone('97 00 00 01')).toBe('0197000001');
    expect(parseImportPhone(197000001)).toBe('0197000001');
    expect(parseImportPhone('+229 97000001')).toBe('0197000001');
    expect(parseImportPhone('01 97 00 00 01')).toBe('0197000001');
  });
});

describe('parseImportRows', () => {
  it('ligne valide : fiche prête, classe retrouvée sans tenir compte de la casse', () => {
    const { rows } = parseImportRows([HEADER, row()], context);
    expect(rows[0]?.errors).toEqual({});
    expect(rows[0]?.form?.classroomId).toBe(context.classrooms[0]?.id);
    expect(rows[0]?.lastName).toBe('AGOSSOU');
    expect(rows[0]?.line).toBe(2);
  });
  it('erreurs par colonne, lignes vides ignorées', () => {
    const { rows } = parseImportRows(
      [[], HEADER, row({ 2: 'X', 3: '31/02/2015', 5: '6e Z', 7: '123' }), ['', '', '']],
      context,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.line).toBe(3);
    expect(rows[0]?.form).toBeNull();
    expect(rows[0]?.errors).toMatchObject({
      sex: 'Choisissez le sexe',
      birthDate: 'Date invalide (JJ/MM/AAAA)',
      classroom: 'Classe « 6e Z » inconnue cette année',
      guardianPhone: expect.stringMatching(/Numéro invalide/),
    });
  });
  it('déjà inscrit ou en double dans le fichier : écarté', () => {
    const { rows } = parseImportRows(
      [HEADER, row({ 0: 'Hounsou', 1: 'Marc', 3: '10/01/2014' }), row(), row({ 7: '0197000002' })],
      context,
    );
    expect(rows[0]?.errors.row).toBe('Déjà inscrit (CSB-000007)');
    expect(rows[1]?.errors).toEqual({});
    expect(rows[2]?.errors.row).toBe('Même élève qu’à la ligne 3');
  });
  it('redoublant : oui / x', () => {
    const { rows } = parseImportRows([HEADER, row({ 8: 'Oui' })], context);
    expect(rows[0]?.form?.repeating).toBe(true);
  });
  it('en-tête incomplet : rien n’est lu', () => {
    expect(
      parseImportRows(
        [
          ['Nom', 'Prénoms'],
          ['A', 'B'],
        ],
        context,
      ).missing,
    ).toContain('sex');
  });
});

describe('parseCsv', () => {
  it('point-virgule (Excel français), BOM, guillemets', () => {
    expect(parseCsv('\uFEFFNom;Prénoms\r\n"DOSSOU; fils";"Jean ""Jo"""\r\n')).toEqual([
      ['Nom', 'Prénoms'],
      ['DOSSOU; fils', 'Jean "Jo"'],
    ]);
  });
  it('virgule', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});
