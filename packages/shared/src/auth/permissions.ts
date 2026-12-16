/**
 * Permissions et rôles par défaut.
 *
 * Chaque école possède ses rôles : un intitulé + une liste de permissions cochées.
 * Les rôles ci-dessous sont créés automatiquement à la création d'une école ;
 * l'école peut les modifier (sauf « Promoteur / Fondateur ») ou en créer d'autres.
 *
 * Ce fichier n'utilise pas zod : il est importé par le bundle initial du front
 * via le sous-chemin « @ecole/shared/permissions ».
 */

export const PERMISSION_GROUPS = [
  {
    key: 'settings',
    permissions: ['school.manage', 'year.manage', 'classes.manage', 'users.manage', 'roles.manage'],
  },
  {
    key: 'students',
    permissions: [
      'students.view',
      'students.edit',
      'students.import',
      'students.archive',
      'students.contacts',
    ],
  },
  {
    key: 'grades',
    permissions: [
      'grades.view.all',
      'grades.view.assigned',
      'grades.edit.all',
      'grades.edit.assigned',
      'reportCards.generate',
      'reportCards.publish',
    ],
  },
  {
    key: 'payments',
    permissions: [
      'payments.view',
      'payments.collect',
      'payments.cancel',
      'fees.manage',
      'payments.remind',
    ],
  },
  {
    key: 'attendance',
    permissions: [
      'attendance.take.all',
      'attendance.take.assigned',
      'attendance.view',
      'attendance.justify',
    ],
  },
  {
    key: 'messages',
    permissions: ['messages.send', 'messages.history'],
  },
  {
    key: 'oversight',
    permissions: ['dashboard.finance', 'dashboard.pedagogy', 'audit.view'],
  },
] as const;

export type PermissionGroupKey = (typeof PERMISSION_GROUPS)[number]['key'];
export type Permission = (typeof PERMISSION_GROUPS)[number]['permissions'][number];

export const PERMISSIONS: readonly Permission[] = PERMISSION_GROUPS.flatMap((g) => g.permissions);

const PERMISSION_SET = new Set<string>(PERMISSIONS);
export const isPermission = (value: unknown): value is Permission =>
  typeof value === 'string' && PERMISSION_SET.has(value);

/**
 * Permissions qui en entraînent d'autres : saisir les notes de toute l'école
 * implique de pouvoir les voir, etc. Appliqué à chaque enregistrement d'un rôle.
 */
export const PERMISSION_IMPLIES: Partial<Record<Permission, readonly Permission[]>> = {
  'grades.edit.all': ['grades.view.all', 'grades.edit.assigned'],
  'grades.edit.assigned': ['grades.view.assigned'],
  'grades.view.all': ['grades.view.assigned'],
  'reportCards.publish': ['reportCards.generate'],
  'reportCards.generate': ['grades.view.all'],
  'students.edit': ['students.view'],
  'students.import': ['students.edit'],
  'students.archive': ['students.edit'],
  'students.contacts': ['students.view'],
  'payments.collect': ['payments.view', 'students.view'],
  'payments.cancel': ['payments.collect'],
  'payments.remind': ['payments.view'],
  'fees.manage': ['payments.view'],
  'attendance.take.all': ['attendance.take.assigned', 'attendance.view'],
  'attendance.justify': ['attendance.view'],
  'messages.send': ['messages.history'],
  'roles.manage': ['users.manage'],
};

/** Ajoute les permissions impliquées, retire les doublons et trie dans l'ordre du catalogue. */
export function expandPermissions(permissions: Iterable<Permission>): Permission[] {
  const result = new Set<Permission>();
  const visit = (p: Permission): void => {
    if (result.has(p)) return;
    result.add(p);
    PERMISSION_IMPLIES[p]?.forEach(visit);
  };
  for (const p of permissions) visit(p);
  return PERMISSIONS.filter((p) => result.has(p));
}

export function hasPermission(granted: readonly string[], permission: Permission): boolean {
  return granted.includes(permission);
}

export function hasAnyPermission(
  granted: readonly string[],
  permissions: readonly Permission[],
): boolean {
  return permissions.some((p) => granted.includes(p));
}

// ───────────────────────────── Rôles par défaut ─────────────────────────────

export const FOUNDER_ROLE_KEY = 'FOUNDER';

export const DEFAULT_ROLE_KEYS = [
  'FOUNDER',
  'DIRECTOR',
  'STUDIES_DIRECTOR',
  'GENERAL_SUPERVISOR',
  'SUPERVISOR',
  'ACCOUNTANT',
  'CASHIER',
  'SECRETARY',
  'TEACHER',
] as const;
export type DefaultRoleKey = (typeof DEFAULT_ROLE_KEYS)[number];

export interface DefaultRole {
  key: DefaultRoleKey;
  name: string;
  description: string;
  permissions: readonly Permission[];
  /** Rôle verrouillé : ni modifiable ni supprimable (Promoteur). */
  locked: boolean;
}

export const DEFAULT_ROLES: readonly DefaultRole[] = [
  {
    key: 'FOUNDER',
    name: 'Promoteur / Fondateur',
    description:
      'Propriétaire de l’établissement : accès complet, y compris finances et journal d’audit.',
    permissions: PERMISSIONS,
    locked: true,
  },
  {
    key: 'DIRECTOR',
    name: 'Directeur',
    description: 'Dirige l’établissement : paramétrage, comptes et vue d’ensemble.',
    permissions: PERMISSIONS,
    locked: false,
  },
  {
    key: 'STUDIES_DIRECTOR',
    name: 'Censeur / Directeur des études',
    description: 'Pédagogie : notes de toutes les classes, bulletins, périodes.',
    permissions: expandPermissions([
      'year.manage',
      'classes.manage',
      'students.edit',
      'students.contacts',
      'grades.edit.all',
      'reportCards.publish',
      'attendance.view',
      'attendance.justify',
      'messages.send',
      'dashboard.pedagogy',
    ]),
    locked: false,
  },
  {
    key: 'GENERAL_SUPERVISOR',
    name: 'Surveillant général',
    description: 'Discipline et assiduité : appel, retards, justificatifs, SMS d’absence.',
    permissions: expandPermissions([
      'students.contacts',
      'attendance.take.all',
      'attendance.justify',
      'messages.send',
      'dashboard.pedagogy',
    ]),
    locked: false,
  },
  {
    key: 'SUPERVISOR',
    name: 'Surveillant',
    description: 'Fait l’appel et note les retards.',
    permissions: expandPermissions(['students.view', 'attendance.take.all']),
    locked: false,
  },
  {
    key: 'ACCOUNTANT',
    name: 'Comptable / Intendant',
    description: 'Frais, encaissements, annulations, impayés et relances.',
    permissions: expandPermissions([
      'students.contacts',
      'payments.cancel',
      'fees.manage',
      'payments.remind',
      'dashboard.finance',
      'messages.history',
    ]),
    locked: false,
  },
  {
    key: 'CASHIER',
    name: 'Caissier',
    description: 'Encaisse les paiements et remet les reçus. Ne peut pas annuler.',
    permissions: expandPermissions(['payments.collect']),
    locked: false,
  },
  {
    key: 'SECRETARY',
    name: 'Secrétaire',
    description: 'Inscriptions, fiches élèves, imports et listes.',
    permissions: expandPermissions(['students.import', 'students.contacts']),
    locked: false,
  },
  {
    key: 'TEACHER',
    name: 'Enseignant',
    description: 'Ses classes et matières : saisie des notes et appel.',
    permissions: expandPermissions(['grades.edit.assigned', 'attendance.take.assigned']),
    locked: false,
  },
];

/** Rôles proposés pour le premier compte d'une école créée par la plateforme. */
export const FIRST_ADMIN_ROLE_KEYS = [
  'FOUNDER',
  'DIRECTOR',
] as const satisfies readonly DefaultRoleKey[];
export type FirstAdminRoleKey = (typeof FIRST_ADMIN_ROLE_KEYS)[number];

// ───────────────────────────── Règles de délégation ─────────────────────────────

export interface RoleLike {
  key: string | null;
  permissions: readonly string[];
}

/**
 * Peut-on attribuer ce rôle (ou gérer une personne qui l'a) ?
 * - Personne ne donne une permission qu'il n'a pas lui-même (pas d'élévation de droits).
 * - Seul un Promoteur gère les comptes Promoteur.
 */
export function canDelegateRole(actor: RoleLike, target: RoleLike): boolean {
  if (target.key === FOUNDER_ROLE_KEY && actor.key !== FOUNDER_ROLE_KEY) return false;
  return target.permissions.every((p) => actor.permissions.includes(p));
}

/** Peut-on enregistrer un rôle avec ces permissions ? Mêmes règles que pour l'attribuer. */
export function canGrantPermissions(actor: RoleLike, permissions: readonly string[]): boolean {
  return permissions.every((p) => actor.permissions.includes(p));
}
