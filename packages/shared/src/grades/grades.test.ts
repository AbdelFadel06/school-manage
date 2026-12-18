import { describe, expect, it } from 'vitest';
import { parseFormula } from './formula';
import { computeSubjectAverage } from './subject-average';
import { computeGeneralAverage } from './general-average';
import { computeRanks, formatRank } from './rank';
import { getMention } from './mention';
import { defaultPeriodId } from './default-period';

describe('moyenne par matière', () => {
  const formula = parseFormula('(I + D + C) / 3');

  it('fait la moyenne de chaque type, quel que soit le nombre de notes', () => {
    const r = computeSubjectAverage(formula, {
      interrogations: [12, 14, null, 10], // I = 12 (la note non saisie est ignorée)
      devoirs: [10, 11, 12], // D = 11
      compositions: [16], // C = 16
    });
    expect(r).toEqual({ ok: true, value: 13 });
  });

  it('arrondit à 2 décimales', () => {
    const r = computeSubjectAverage(parseFormula('(I + 2 * D) / 3'), {
      interrogations: [13],
      devoirs: [10, 11],
      compositions: [],
    });
    expect(r).toEqual({ ok: true, value: 11.33 }); // D = 10,5 → (13 + 21) / 3 = 11,333…
  });

  it("n'est pas calculable si un type utilisé n'a aucune note", () => {
    const r = computeSubjectAverage(formula, {
      interrogations: [12],
      devoirs: [10],
      compositions: [null],
    });
    expect(r).toEqual({ ok: false, reason: 'missing', missing: ['C'] });
  });

  it('donne accès aux notes individuelles', () => {
    const r = computeSubjectAverage(parseFormula('MAX(C1; C2)'), {
      interrogations: [],
      devoirs: [],
      compositions: [9, 14],
    });
    expect(r).toEqual({ ok: true, value: 14 });
  });
});

describe('moyenne générale', () => {
  it('pondère par les coefficients', () => {
    expect(
      computeGeneralAverage([
        { average: 12, coefficient: 4 },
        { average: 15, coefficient: 2 },
        { average: 9, coefficient: 1 },
      ]),
    ).toBe(12.43); // (48 + 30 + 9) / 7 = 12,428…
  });

  it('exclut les matières sans moyenne', () => {
    expect(
      computeGeneralAverage([
        { average: 12, coefficient: 4 },
        { average: null, coefficient: 2 },
      ]),
    ).toBe(12);
    expect(computeGeneralAverage([{ average: null, coefficient: 2 }])).toBeNull();
  });
});

describe('rangs', () => {
  it('gère les ex aequo : 1er, 2e ex., 2e ex., 4e', () => {
    const r = computeRanks([
      { id: 'a', average: 15 },
      { id: 'b', average: 12.5 },
      { id: 'c', average: 12.5 },
      { id: 'd', average: 10 },
      { id: 'e', average: null },
    ]);
    expect(r.map((x) => (x.rank === null ? '-' : formatRank(x.rank, x.tied)))).toEqual([
      '1er',
      '2e ex.',
      '2e ex.',
      '4e',
      '-',
    ]);
  });

  it('marque deux premiers ex aequo', () => {
    const r = computeRanks([
      { id: 'a', average: 14 },
      { id: 'b', average: 14 },
    ]);
    expect(r.map((x) => formatRank(x.rank ?? 0, x.tied))).toEqual(['1er ex.', '1er ex.']);
  });
});

describe('mentions', () => {
  it('applique les seuils (bornes incluses)', () => {
    expect(getMention(16)).toBe('Très bien');
    expect(getMention(13.99)).toBe('Assez bien');
    expect(getMention(10)).toBe('Passable');
    expect(getMention(9.99)).toBe('Insuffisant');
  });

  it('accepte des seuils propres à l’établissement', () => {
    expect(getMention(11, [{ min: 10, label: 'Admis' }])).toBe('Admis');
    expect(getMention(8, [{ min: 10, label: 'Admis' }])).toBeNull();
  });
});

describe('defaultPeriodId', () => {
  const p = (id: string, startDate: string | null, locked = false) => ({ id, startDate, locked });
  it('dernière période commencée et ouverte', () => {
    expect(
      defaultPeriodId(
        [p('t1', '2026-09-15', true), p('t2', '2027-01-05'), p('t3', '2027-04-10')],
        '2027-02-01',
      ),
    ).toBe('t2');
  });
  it('dates inconnues : première non verrouillée', () => {
    expect(defaultPeriodId([p('t1', null), p('t2', null)], '2027-02-01')).toBe('t1');
  });
  it('tout verrouillé : la dernière', () => {
    expect(defaultPeriodId([p('s1', null, true), p('s2', null, true)])).toBe('s2');
  });
});
