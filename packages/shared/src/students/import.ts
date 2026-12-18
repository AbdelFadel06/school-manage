import { DEFAULT_NATIONALITY, studentFormSchema, type StudentFormInput } from '../schemas/students';
import { searchKey } from './search';

/** Valeur d'une cellule Excel ou CSV. */
export type ImportCell = string | number | boolean | Date | null | undefined;

/** Colonnes du fichier d'import, dans l'ordre du modèle. */
export const IMPORT_COLUMNS = [
  { key: 'lastName', title: 'Nom', required: true, aliases: ['nom de famille', 'nom eleve'] },
  { key: 'firstNames', title: 'Prénoms', required: true, aliases: ['prenom', 'prenoms eleve'] },
  { key: 'sex', title: 'Sexe', required: true, aliases: ['genre'] },
  {
    key: 'birthDate',
    title: 'Date de naissance',
    required: true,
    aliases: ['date naissance', 'ne le', 'nee le', 'ne(e) le', 'naissance'],
  },
  {
    key: 'birthPlace',
    title: 'Lieu de naissance',
    required: true,
    aliases: ['lieu naissance', 'ne a', 'nee a', 'ne(e) a', 'lieu'],
  },
  { key: 'classroom', title: 'Classe', required: true, aliases: [] },
  {
    key: 'guardianName',
    title: 'Nom du parent',
    required: true,
    aliases: ['parent', 'nom parent', 'tuteur', 'nom du tuteur', 'parent / tuteur'],
  },
  {
    key: 'guardianPhone',
    title: 'Téléphone du parent',
    required: true,
    aliases: ['telephone', 'tel', 'tel parent', 'telephone parent', 'contact', 'numero'],
  },
  { key: 'relationship', title: 'Lien', required: false, aliases: ['lien de parente', 'qualite'] },
  { key: 'nationality', title: 'Nationalité', required: false, aliases: [] },
  { key: 'npi', title: 'NPI', required: false, aliases: [] },
  {
    key: 'previousSchool',
    title: 'École d’origine',
    required: false,
    aliases: ["ecole d'origine", 'ecole de provenance', 'provenance'],
  },
  { key: 'repeating', title: 'Redoublant', required: false, aliases: ['redouble', 'red'] },
] as const;

export type ImportColumnKey = (typeof IMPORT_COLUMNS)[number]['key'];

const headerKey = (text: string) =>
  searchKey(text).replace(/[’`]/g, "'").replace(/[:*.]/g, '').trim();

/** Colonnes reconnues dans la ligne d'en-tête (accents, majuscules et variantes acceptés). */
export function mapImportHeaders(header: readonly ImportCell[]): {
  columns: Partial<Record<ImportColumnKey, number>>;
  missing: ImportColumnKey[];
} {
  const columns: Partial<Record<ImportColumnKey, number>> = {};
  header.forEach((cell, index) => {
    const text = headerKey(cellText(cell));
    if (!text) return;
    const column = IMPORT_COLUMNS.find(
      (c) => headerKey(c.title) === text || c.aliases.some((a) => headerKey(a) === text),
    );
    if (column && columns[column.key] === undefined) columns[column.key] = index;
  });
  const missing = IMPORT_COLUMNS.filter((c) => c.required && columns[c.key] === undefined).map(
    (c) => c.key,
  );
  return { columns, missing };
}

/** Texte d'une cellule ; un nombre entier reste sans « .0 ». */
export function cellText(cell: ImportCell): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) return isNaN(cell.getTime()) ? '' : cell.toISOString().slice(0, 10);
  return String(cell).trim();
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Date de naissance lue dans le fichier → AAAA-MM-JJ. Accepte une vraie date Excel,
 * un numéro de série Excel, JJ/MM/AAAA (ou avec - et .) et AAAA-MM-JJ. Sinon : le texte tel quel
 * (refusé ensuite avec un message clair).
 */
export function parseImportDate(cell: ImportCell): string {
  if (cell instanceof Date) {
    // Les dates Excel arrivent à minuit UTC.
    return isNaN(cell.getTime())
      ? ''
      : `${cell.getUTCFullYear()}-${pad(cell.getUTCMonth() + 1)}-${pad(cell.getUTCDate())}`;
  }
  if (typeof cell === 'number' && cell > 0 && cell < 100_000) {
    const d = new Date(Math.round((cell - 25_569) * 86_400_000)); // 1er janvier 1970 = 25569
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const text = cellText(cell);
  const fr = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (fr) return `${fr[3]}-${pad(Number(fr[2]))}-${pad(Number(fr[1]))}`;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (iso) return `${iso[1]}-${pad(Number(iso[2]))}-${pad(Number(iso[3]))}`;
  return text;
}

/** M / F, ou '' si non reconnu. */
export function parseImportSex(cell: ImportCell): 'M' | 'F' | '' {
  const v = searchKey(cellText(cell));
  if (['m', 'masculin', 'masc', 'g', 'garcon', 'h', 'homme'].includes(v)) return 'M';
  if (['f', 'feminin', 'fem', 'fille', 'femme'].includes(v)) return 'F';
  return '';
}

export function parseImportRelationship(cell: ImportCell) {
  const v = searchKey(cellText(cell));
  if (['pere', 'papa', 'p'].includes(v)) return 'FATHER' as const;
  if (['mere', 'maman'].includes(v)) return 'MOTHER' as const;
  if (['tuteur', 'tutrice'].includes(v)) return 'GUARDIAN' as const;
  return 'OTHER' as const;
}

/**
 * Téléphone du fichier. Un ancien numéro à 8 chiffres reçoit le préfixe « 01 »
 * (numérotation à 10 chiffres depuis le 30/11/2024) ; un « 0 » perdu par Excel est rétabli.
 */
export function parseImportPhone(cell: ImportCell): string {
  const text = cellText(cell).replace(/[\s.\-()]/g, '');
  const local = text.replace(/^(\+229|00229)/, '');
  if (/^\d{8}$/.test(local)) return `01${local}`;
  if (/^1\d{8}$/.test(local)) return `0${local}`;
  return text;
}

const yes = (cell: ImportCell) =>
  cell === true || ['oui', 'o', 'x', '1', 'vrai', 'yes', 'r'].includes(searchKey(cellText(cell)));

/** Ligne du fichier, prête ou refusée. */
export interface ImportRow {
  /** Numéro de ligne dans le fichier (comme dans Excel). */
  line: number;
  lastName: string;
  firstNames: string;
  classroomName: string;
  /** Fiche à enregistrer ; null si la ligne a une erreur. */
  form: StudentFormInput | null;
  /** Champ → message. Vide : la ligne sera importée. */
  errors: Partial<Record<ImportColumnKey | 'row', string>>;
}

export interface ImportContext {
  classrooms: ReadonlyArray<{ id: string; name: string }>;
  /** Élèves déjà inscrits (ou en attente d'envoi) : jamais importés deux fois. */
  existing: ReadonlyArray<{
    lastName: string;
    firstNames: string;
    birthDate: string | null;
    matricule: string | null;
  }>;
  newId: () => string;
}

/** Message d'erreur du formulaire → colonne du fichier. */
const FIELD_COLUMN: Record<string, ImportColumnKey> = {
  lastName: 'lastName',
  firstNames: 'firstNames',
  sex: 'sex',
  birthDate: 'birthDate',
  birthPlace: 'birthPlace',
  nationality: 'nationality',
  npi: 'npi',
  previousSchool: 'previousSchool',
  classroomId: 'classroom',
  'guardians.0.fullName': 'guardianName',
  'guardians.0.phone': 'guardianPhone',
};

const identity = (s: { lastName: string; firstNames: string; birthDate: string | null }) =>
  `${searchKey(s.lastName)}|${searchKey(s.firstNames)}|${s.birthDate ?? ''}`;

/**
 * Lit les lignes d'un fichier (la première ligne non vide est l'en-tête) et prépare
 * une fiche par élève, validée comme une inscription saisie à la main.
 */
export function parseImportRows(
  rows: ReadonlyArray<ReadonlyArray<ImportCell>>,
  context: ImportContext,
): { missing: ImportColumnKey[]; rows: ImportRow[] } {
  const headerIndex = rows.findIndex((r) => r.some((c) => cellText(c) !== ''));
  if (headerIndex < 0)
    return { missing: IMPORT_COLUMNS.filter((c) => c.required).map((c) => c.key), rows: [] };
  const { columns, missing } = mapImportHeaders(rows[headerIndex]!);
  if (missing.length > 0) return { missing, rows: [] };

  const classes = new Map(context.classrooms.map((c) => [searchKey(c.name).replace(/\s/g, ''), c]));
  const known = new Map(context.existing.map((s) => [identity(s), s.matricule]));
  const seen = new Map<string, number>();
  const npis = new Map<string, number>();
  const result: ImportRow[] = [];

  rows.slice(headerIndex + 1).forEach((cells, i) => {
    const line = headerIndex + i + 2;
    const get = (key: ImportColumnKey): ImportCell => {
      const index = columns[key];
      return index === undefined ? undefined : cells[index];
    };
    if (!cells.some((c) => cellText(c) !== '')) return; // ligne vide

    const classroomName = cellText(get('classroom'));
    const classroom = classes.get(searchKey(classroomName).replace(/\s/g, ''));
    const form = {
      id: context.newId(),
      lastName: cellText(get('lastName')),
      firstNames: cellText(get('firstNames')),
      sex: parseImportSex(get('sex')),
      birthDate: parseImportDate(get('birthDate')),
      birthPlace: cellText(get('birthPlace')),
      nationality: cellText(get('nationality')) || DEFAULT_NATIONALITY,
      npi: cellText(get('npi')) || null,
      previousSchool: cellText(get('previousSchool')) || null,
      medicalNotes: null,
      classroomId: classroom?.id ?? '',
      repeating: yes(get('repeating')),
      guardians: [
        {
          id: context.newId(),
          relationship: parseImportRelationship(get('relationship')),
          fullName: cellText(get('guardianName')),
          phone: parseImportPhone(get('guardianPhone')),
        },
      ],
    };

    const errors: ImportRow['errors'] = {};
    const parsed = studentFormSchema.safeParse(form);
    if (!parsed.success)
      for (const issue of parsed.error.issues) {
        const column = FIELD_COLUMN[issue.path.join('.')];
        if (column) errors[column] ??= issue.message;
      }
    if (!classroom)
      errors.classroom = classroomName
        ? `Classe « ${classroomName} » inconnue cette année`
        : 'Classe obligatoire';

    if (parsed.success) {
      const key = identity(parsed.data);
      const matricule = known.get(key);
      if (known.has(key)) errors.row = matricule ? `Déjà inscrit (${matricule})` : 'Déjà inscrit';
      else if (seen.has(key)) errors.row = `Même élève qu’à la ligne ${seen.get(key)}`;
      else seen.set(key, line);
      const npi = parsed.data.npi;
      if (npi && !errors.row) {
        if (npis.has(npi)) errors.npi = `NPI déjà donné à la ligne ${npis.get(npi)}`;
        else npis.set(npi, line);
      }
    }

    result.push({
      line,
      lastName: form.lastName.toLocaleUpperCase('fr'),
      firstNames: form.firstNames,
      classroomName: classroom?.name ?? classroomName,
      // Validée ci-dessus : c'est bien une saisie d'inscription.
      form: parsed.success && Object.keys(errors).length === 0 ? (form as StudentFormInput) : null,
      errors,
    });
  });
  return { missing: [], rows: result };
}

/**
 * Lit un fichier CSV (séparateur ; , ou tabulation, détecté sur l'en-tête ; guillemets gérés).
 */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
  const count = (sep: string) => firstLine.split(sep).length;
  const sep = [';', ',', '\t'].reduce((best, s) => (count(s) > count(best) ? s : best), ';');

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === sep) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
