import { describe, expect, it } from 'vitest';
import { studentFormSchema } from '../schemas/students';
import { compareStudents, matchesStudent } from './search';

const id = (n: number) => `0191b4d0-0000-7000-8000-00000000000${n}`;
const valid = {
  id: id(1),
  lastName: ' agossou ',
  firstNames: 'Éric Koffi',
  sex: 'M',
  birthDate: '2015-03-02',
  birthPlace: 'Cotonou',
  nationality: 'Béninoise',
  npi: '',
  previousSchool: '',
  medicalNotes: null,
  classroomId: id(2),
  repeating: false,
  guardians: [
    { id: id(3), relationship: 'MOTHER', fullName: 'Awa Agossou', phone: '01 97 00 00 01' },
  ],
};

describe('studentFormSchema', () => {
  it('nom en majuscules, champs vides → null, téléphone normalisé', () => {
    const s = studentFormSchema.parse(valid);
    expect(s.lastName).toBe('AGOSSOU');
    expect(s.npi).toBeNull();
    expect(s.previousSchool).toBeNull();
    expect(s.guardians[0]?.phone).toBe('+2290197000001');
  });

  it('NPI : 10 chiffres', () => {
    expect(studentFormSchema.safeParse({ ...valid, npi: '12345' }).success).toBe(false);
    expect(studentFormSchema.parse({ ...valid, npi: '12345 67890' }).npi).toBe('1234567890');
  });

  it('au moins un parent ; pas deux fois le même numéro', () => {
    expect(studentFormSchema.safeParse({ ...valid, guardians: [] }).success).toBe(false);
    const twice = [valid.guardians[0], { ...valid.guardians[0], id: id(4) }];
    expect(studentFormSchema.safeParse({ ...valid, guardians: twice }).success).toBe(false);
  });

  it('date de naissance réelle', () => {
    expect(studentFormSchema.safeParse({ ...valid, birthDate: '2015-02-30' }).success).toBe(false);
  });
});

describe('recherche', () => {
  const s = { lastName: 'HOUNKPATIN', firstNames: 'Rémi', matricule: 'CSB-000012' };
  it.each([
    ['remi', true],
    ['hounk rémi', true],
    ['000012', true],
    ['remy', false],
  ])('« %s » → %s', (q, ok) => expect(matchesStudent(s, q)).toBe(ok));

  it('ordre alphabétique sans accents', () => {
    const list = [
      { lastName: 'ZINSOU', firstNames: 'A' },
      { lastName: 'ÉKUÉ', firstNames: 'B' },
      { lastName: 'ADJOVI', firstNames: 'C' },
    ];
    expect(list.sort(compareStudents).map((x) => x.lastName)).toEqual(['ADJOVI', 'ÉKUÉ', 'ZINSOU']);
  });
});
