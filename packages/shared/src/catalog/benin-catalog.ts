import type { Cycle } from '../schemas/classes';

/**
 * Catalogue de PROPOSITIONS pour le paramétrage d'un établissement béninois.
 * L'école coche ses cycles, puis ajoute, modifie ou supprime niveaux, matières et coefficients.
 * Rien n'est imposé : ces valeurs servent seulement à préremplir.
 *
 * Fiabilité des coefficients (recherche du 10/12/2026) :
 * - 6e, 5e : coefficient 1 pour toutes les matières (arrêté n° 002/MESTFP du 06/01/2017, art. 4 ;
 *   repris par la circulaire 2024-2025). → « official »
 * - 4e, 3e : Maths 3, EPS 1, autres 2 (communiqué appliqué depuis 2021-2022, texte non lu en entier).
 *   → « to_verify »
 * - 2nde, 1re, Tle : coefficients des épreuves du BAC par série (Office du Baccalauréat,
 *   arrêté interministériel n° 016-2003 modifié). Ce sont des coefficients d'EXAMEN, proposés
 *   pour les bulletins. → « to_verify »
 * - Primaire : aucune grille officielle trouvée, coefficient 1 par défaut. → « to_verify »
 * - Maternelle : pas de notes chiffrées, pas de matières proposées.
 */

export type CatalogReliability = 'official' | 'to_verify';

export interface CatalogSubject {
  name: string;
  shortName: string;
  coefficient: number;
}

export interface CatalogLevel {
  name: string;
  order: number;
  /** Matières pour un niveau sans série (primaire, 1er cycle). */
  subjects?: CatalogSubject[];
  /** Matières par série (2nd cycle) : code de série → matières. */
  subjectsBySeries?: Record<string, CatalogSubject[]>;
  reliability: CatalogReliability;
  source: string;
}

export interface CatalogCycle {
  cycle: Cycle;
  label: string;
  description: string;
  levels: CatalogLevel[];
}

export interface CatalogSeries {
  code: string;
  name: string;
}

const s = (name: string, shortName: string, coefficient: number): CatalogSubject => ({
  name,
  shortName,
  coefficient,
});

// ───────────── Primaire ─────────────
const PRIMARY_SOURCE = 'Aucune grille officielle trouvée : coefficient 1 par défaut, à vérifier';
const primarySubjects = (): CatalogSubject[] => [
  s('Français', 'Français', 1),
  s('Mathématiques', 'Maths', 1),
  s('Éducation scientifique et technologique', 'EST', 1),
  s('Éducation sociale', 'ES', 1),
  s('Éducation artistique', 'EA', 1),
  s('Éducation physique et sportive', 'EPS', 1),
];

// ───────────── 1er cycle ─────────────
const firstCycleSubjects = (coef: (name: string) => number, withLv2: boolean): CatalogSubject[] => {
  const list = [
    s('Français', 'Français', coef('Français')),
    s('Anglais', 'Anglais', coef('Anglais')),
    s('Mathématiques', 'Maths', coef('Mathématiques')),
    s('Physique, chimie et technologie', 'PCT', coef('PCT')),
    s('Sciences de la vie et de la terre', 'SVT', coef('SVT')),
    s('Histoire-Géographie', 'Hist-Géo', coef('Histoire-Géographie')),
    s('Éducation physique et sportive', 'EPS', coef('EPS')),
  ];
  if (withLv2) list.splice(2, 0, s('Langue vivante 2 (Allemand / Espagnol)', 'LV2', coef('LV2')));
  return list;
};
const SOURCE_6E_5E =
  'Arrêté n° 002/MESTFP du 06/01/2017 (art. 4) et circulaire 2024-2025 : coefficient 1';
const SOURCE_4E_3E =
  'Communiqué applicable depuis 2021-2022 (Maths 3, EPS 1, autres 2) : texte non vérifié en entier';
const coef4e3e = (name: string): number => (name === 'Mathématiques' ? 3 : name === 'EPS' ? 1 : 2);

// ───────────── 2nd cycle (coefficients des épreuves du BAC) ─────────────
const BAC_SOURCE =
  'Coefficients des épreuves du BAC (Office du Baccalauréat, arrêté n° 016-2003 modifié) : proposés pour les bulletins, à vérifier';

const PHILO = s('Philosophie', 'Philo', 0); // coefficient renseigné par série ci-dessous

/** Matières de Terminale par série (grille du BAC). */
const terminaleBySeries: Record<string, CatalogSubject[]> = {
  A1: [
    s('Français', 'Français', 5),
    { ...PHILO, coefficient: 4 },
    s('Histoire-Géographie', 'Hist-Géo', 3),
    s('Anglais', 'Anglais', 3),
    s('Langue vivante 2 (Allemand / Espagnol)', 'LV2', 2),
    s('Mathématiques', 'Maths', 2),
    s('Sciences de la vie et de la terre', 'SVT', 2),
    s('Éducation physique et sportive', 'EPS', 1),
  ],
  A2: [
    s('Français', 'Français', 4),
    { ...PHILO, coefficient: 3 },
    s('Histoire-Géographie', 'Hist-Géo', 5),
    s('Anglais', 'Anglais', 3),
    s('Langue vivante 2 (Allemand / Espagnol)', 'LV2', 2),
    s('Mathématiques', 'Maths', 2),
    s('Sciences de la vie et de la terre', 'SVT', 2),
    s('Éducation physique et sportive', 'EPS', 1),
  ],
  B: [
    s('Français', 'Français', 4),
    { ...PHILO, coefficient: 3 },
    s('Histoire-Géographie', 'Hist-Géo', 4),
    s('Anglais', 'Anglais', 2),
    s('Économie', 'Éco', 4),
    s('Mathématiques', 'Maths', 2),
    s('Sciences de la vie et de la terre', 'SVT', 2),
    s('Éducation physique et sportive', 'EPS', 1),
  ],
  C: [
    s('Mathématiques', 'Maths', 6),
    s('Physique, chimie et technologie', 'PCT', 5),
    s('Français', 'Français', 2),
    s('Anglais', 'Anglais', 2),
    s('Sciences de la vie et de la terre', 'SVT', 2),
    s('Histoire-Géographie', 'Hist-Géo', 2),
    { ...PHILO, coefficient: 2 },
    s('Éducation physique et sportive', 'EPS', 1),
  ],
  D: [
    s('Mathématiques', 'Maths', 4),
    s('Physique, chimie et technologie', 'PCT', 4),
    s('Sciences de la vie et de la terre', 'SVT', 5),
    s('Français', 'Français', 2),
    s('Anglais', 'Anglais', 2),
    s('Histoire-Géographie', 'Hist-Géo', 2),
    { ...PHILO, coefficient: 2 },
    s('Éducation physique et sportive', 'EPS', 1),
  ],
  E: [
    s('Mathématiques', 'Maths', 5),
    s('Sciences physiques', 'SP', 4),
    s('Construction mécanique', 'Const. méca', 3),
    s('Travaux pratiques', 'TP', 3),
    s('Étude de fabrication / Technologie', 'Techno', 2),
    s('Français', 'Français', 2),
    s('Anglais', 'Anglais', 1),
    { ...PHILO, coefficient: 1 },
    s('Éducation physique et sportive', 'EPS', 1),
  ],
  G1: [
    s('Étude de cas', 'Étude de cas', 4),
    s('Techniques de base de secrétariat', 'Secrétariat', 3),
    s('Compte rendu, PV et rapport', 'CR-PV', 3),
    s('Français', 'Français', 3),
    s('Économie', 'Éco', 3),
    s('Anglais', 'Anglais', 2),
    s('Droit administratif et droit du travail', 'Droit', 2),
    s('Géographie économique', 'Géo éco', 1),
    { ...PHILO, coefficient: 1 },
    s('Éducation physique et sportive', 'EPS', 1),
  ],
  G2: [
    s('Étude de cas', 'Étude de cas', 6),
    s('Français', 'Français', 3),
    s('Économie', 'Éco', 3),
    s('Mathématiques appliquées', 'Maths appl.', 3),
    s('Anglais', 'Anglais', 2),
    s('Droit (TBAD, finances publiques)', 'Droit', 2),
    { ...PHILO, coefficient: 1 },
    s('Éducation physique et sportive', 'EPS', 1),
  ],
  G3: [
    s('Étude de cas', 'Étude de cas', 6),
    s('Français', 'Français', 3),
    s('Économie', 'Éco', 3),
    s('Mathématiques appliquées', 'Maths appl.', 3),
    s('Anglais', 'Anglais', 2),
    s('Droit (TBAD, finances publiques)', 'Droit', 2),
    { ...PHILO, coefficient: 1 },
    s('Éducation physique et sportive', 'EPS', 1),
  ],
};

/** 2nde et 1re : même grille, sans la philosophie (enseignée en Terminale ; à vérifier). */
const withoutPhilosophy = (bySeries: Record<string, CatalogSubject[]>) =>
  Object.fromEntries(
    Object.entries(bySeries).map(([code, list]) => [
      code,
      list.filter((x) => x.name !== 'Philosophie'),
    ]),
  );

export const BENIN_SERIES: readonly CatalogSeries[] = [
  { code: 'A1', name: 'Lettres – langues' },
  { code: 'A2', name: 'Lettres – histoire-géographie' },
  { code: 'B', name: 'Économie et sciences sociales' },
  { code: 'C', name: 'Mathématiques et sciences physiques' },
  { code: 'D', name: 'Mathématiques et sciences de la nature' },
  { code: 'E', name: 'Mathématiques et techniques' },
  { code: 'F', name: 'Techniques industrielles' },
  { code: 'G1', name: 'Techniques administratives' },
  { code: 'G2', name: 'Techniques quantitatives de gestion' },
  { code: 'G3', name: 'Techniques commerciales' },
];

export const BENIN_CATALOG: readonly CatalogCycle[] = [
  {
    cycle: 'MATERNELLE',
    label: 'Maternelle',
    description: 'Maternelle 1 et 2',
    levels: [
      {
        name: 'Maternelle 1',
        order: 1,
        reliability: 'to_verify',
        source: 'Pas de notes chiffrées',
      },
      {
        name: 'Maternelle 2',
        order: 2,
        reliability: 'to_verify',
        source: 'Pas de notes chiffrées',
      },
    ],
  },
  {
    cycle: 'PRIMAIRE',
    label: 'Primaire',
    description: 'Du CI au CM2',
    levels: ['CI', 'CP', 'CE1', 'CE2', 'CM1', 'CM2'].map((name, i) => ({
      name,
      order: 10 + i,
      subjects: primarySubjects(),
      reliability: 'to_verify' as const,
      source: PRIMARY_SOURCE,
    })),
  },
  {
    cycle: 'SECONDAIRE_1',
    label: 'Secondaire 1er cycle',
    description: 'De la 6e à la 3e',
    levels: [
      {
        name: '6e',
        order: 20,
        subjects: firstCycleSubjects(() => 1, false),
        reliability: 'official',
        source: SOURCE_6E_5E,
      },
      {
        name: '5e',
        order: 21,
        subjects: firstCycleSubjects(() => 1, false),
        reliability: 'official',
        source: SOURCE_6E_5E,
      },
      {
        name: '4e',
        order: 22,
        subjects: firstCycleSubjects(coef4e3e, true),
        reliability: 'to_verify',
        source: SOURCE_4E_3E,
      },
      {
        name: '3e',
        order: 23,
        subjects: firstCycleSubjects(coef4e3e, true),
        reliability: 'to_verify',
        source: SOURCE_4E_3E,
      },
    ],
  },
  {
    cycle: 'SECONDAIRE_2',
    label: 'Secondaire 2nd cycle',
    description: 'De la 2nde à la Terminale, par série',
    levels: [
      {
        name: '2nde',
        order: 30,
        subjectsBySeries: withoutPhilosophy(terminaleBySeries),
        reliability: 'to_verify',
        source: BAC_SOURCE,
      },
      {
        name: '1re',
        order: 31,
        subjectsBySeries: withoutPhilosophy(terminaleBySeries),
        reliability: 'to_verify',
        source: BAC_SOURCE,
      },
      {
        name: 'Tle',
        order: 32,
        subjectsBySeries: terminaleBySeries,
        reliability: 'to_verify',
        source: BAC_SOURCE,
      },
    ],
  },
];
