import { z } from 'zod';
import { beninPhoneSchema, BENIN_PHONE_REGEX, normalizeBeninPhone } from '../phone/phone';
import { MATRICULE_PREFIX_REGEX } from '../students/matricule';
import { FIRST_ADMIN_ROLE_KEYS, isPermission, type Permission } from '../auth/permissions';
import { idSchema } from './common';

// ───────────────────────────── Champs communs ─────────────────────────────

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

const emailSchema = z.string().trim().toLowerCase().email('Adresse e-mail invalide').max(160);
const fullNameSchema = z.string().trim().min(2, 'Nom trop court').max(120, 'Nom trop long');

/** E-mail facultatif : une case vide devient `null`. */
export const optionalEmailSchema = z.preprocess(emptyToNull, emailSchema.nullable());
/** Téléphone facultatif (+229 01…) : une case vide devient `null`. */
export const optionalPhoneSchema = z.preprocess(emptyToNull, beninPhoneSchema.nullable());

export const passwordSchema = z
  .string()
  .min(8, '8 caractères minimum')
  .max(128, '128 caractères maximum');

const needsContact = { message: 'Indiquez un e-mail ou un numéro de téléphone', path: ['email'] };

// ───────────────────────────── Connexion ─────────────────────────────

/** Le personnel se connecte avec son e-mail ou son numéro de téléphone. */
export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'E-mail ou téléphone obligatoire').max(160),
  password: z.string().min(1, 'Mot de passe obligatoire').max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Identifiant de connexion → e-mail ou téléphone normalisé, ou null s'il n'est ni l'un ni l'autre. */
export function parseLoginIdentifier(
  identifier: string,
): { email: string } | { phone: string } | null {
  const value = identifier.trim();
  if (value.includes('@')) {
    const email = emailSchema.safeParse(value);
    return email.success ? { email: email.data } : null;
  }
  const phone = normalizeBeninPhone(value);
  return BENIN_PHONE_REGEX.test(phone) ? { phone } : null;
}

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Mot de passe actuel obligatoire').max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: 'Les deux mots de passe ne sont pas identiques',
    path: ['confirmPassword'],
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: "Choisissez un mot de passe différent de l'actuel",
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const selectSchoolSchema = z.object({ schoolId: idSchema });
export type SelectSchoolInput = z.infer<typeof selectSchoolSchema>;

/** Utilisateur connecté, tel que renvoyé par l'API. */
export const authUserSchema = z.object({
  id: idSchema,
  fullName: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  /** Mot de passe provisoire : à changer avant toute autre action. */
  mustChangePassword: z.boolean(),
  /** Gestionnaire de la plateforme (crée les écoles). */
  isPlatformAdmin: z.boolean(),
  /** École active, ou null tant que la personne n'en a pas choisi. */
  school: z.object({ id: idSchema, name: z.string() }).nullable(),
  role: z.object({ id: idSchema, name: z.string(), key: z.string().nullable() }).nullable(),
  permissions: z.array(z.string()),
  /** Écoles auxquelles la personne est rattachée. */
  memberships: z.array(
    z.object({ schoolId: idSchema, schoolName: z.string(), roleName: z.string() }),
  ),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export const otpRequestSchema = z.object({ phone: beninPhoneSchema });
export const otpVerifySchema = z.object({
  phone: beninPhoneSchema,
  code: z.string().regex(/^\d{6}$/, 'Le code contient 6 chiffres'),
});

// ───────────────────────────── Plateforme ─────────────────────────────

const prefixSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(MATRICULE_PREFIX_REGEX, '2 à 6 lettres ou chiffres, ex. CSB');

/** Création d'une école par le gestionnaire de la plateforme, avec son premier compte. */
export const platformSchoolCreateSchema = z
  .object({
    schoolName: z.string().trim().min(2, 'Nom trop court').max(120),
    matriculePrefix: prefixSchema,
    adminFullName: fullNameSchema,
    adminEmail: optionalEmailSchema,
    adminPhone: optionalPhoneSchema,
    adminRoleKey: z.enum(FIRST_ADMIN_ROLE_KEYS),
  })
  .refine((v) => v.adminEmail !== null || v.adminPhone !== null, {
    ...needsContact,
    path: ['adminEmail'],
  });
export type PlatformSchoolCreateInput = z.infer<typeof platformSchoolCreateSchema>;

export const platformSchoolSchema = z.object({
  id: idSchema,
  name: z.string(),
  matriculePrefix: z.string(),
  createdAt: z.string(),
  memberCount: z.number().int().nonnegative(),
  suspendedAt: z.string().nullable(),
  suspendedReason: z.string().nullable(),
});
export type PlatformSchool = z.infer<typeof platformSchoolSchema>;

/** Modification d'une école par la plateforme. Le préfixe est figé dès le premier matricule attribué. */
export const platformSchoolUpdateSchema = z.object({
  name: z.string().trim().min(2, 'Nom trop court').max(120),
  matriculePrefix: prefixSchema,
});
export type PlatformSchoolUpdateInput = z.infer<typeof platformSchoolUpdateSchema>;

export const platformSuspendSchema = z.object({
  reason: z.string().trim().min(3, 'Indiquez le motif').max(200),
});
export type PlatformSuspendInput = z.infer<typeof platformSuspendSchema>;

/** Ajout d'un responsable (Promoteur ou Directeur) à une école existante. */
export const platformAdminAddSchema = z
  .object({
    fullName: fullNameSchema,
    email: optionalEmailSchema,
    phone: optionalPhoneSchema,
    roleKey: z.enum(FIRST_ADMIN_ROLE_KEYS),
  })
  .refine((v) => v.email !== null || v.phone !== null, needsContact);
export type PlatformAdminAddInput = z.infer<typeof platformAdminAddSchema>;

export const membershipActiveSchema = z.object({ isActive: z.boolean() });
export type MembershipActiveInput = z.infer<typeof membershipActiveSchema>;

/** Responsable d'une école, vu par la plateforme (comptes ayant le droit de gérer les rôles). */
export const platformManagerSchema = z.object({
  membershipId: idSchema,
  fullName: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  roleName: z.string(),
  isActive: z.boolean(),
  mustChangePassword: z.boolean(),
  lastLoginAt: z.string().nullable(),
});
export type PlatformManager = z.infer<typeof platformManagerSchema>;

export const platformSchoolDetailSchema = platformSchoolSchema.extend({
  matriculeLocked: z.boolean(), // des matricules ont déjà été attribués
  managers: z.array(platformManagerSchema),
});
export type PlatformSchoolDetail = z.infer<typeof platformSchoolDetailSchema>;

// ───────────────────────────── Journal d'audit ─────────────────────────────

export const auditEntrySchema = z.object({
  id: idSchema,
  createdAt: z.string(),
  action: z.string(),
  entity: z.string(),
  entityLabel: z.string().nullable(),
  actor: z.object({ name: z.string(), platform: z.boolean() }).nullable(),
  schoolName: z.string().nullable(),
  oldValue: z.unknown(),
  newValue: z.unknown(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const auditPageSchema = z.object({
  entries: z.array(auditEntrySchema),
  nextCursor: z.string().nullable(),
});
export type AuditPage = z.infer<typeof auditPageSchema>;

/** Compte créé : le mot de passe provisoire n'est montré qu'une fois. */
export const createdAccountSchema = z.object({
  fullName: z.string(),
  login: z.string(), // e-mail ou téléphone à utiliser pour se connecter
  temporaryPassword: z.string().nullable(), // null : la personne avait déjà un compte
});
export type CreatedAccount = z.infer<typeof createdAccountSchema>;

// ───────────────────────────── Rôles de l'école ─────────────────────────────

export const permissionSchema = z.custom<Permission>(isPermission, 'Permission inconnue');

export const roleInputSchema = z.object({
  name: z.string().trim().min(2, 'Intitulé trop court').max(60, 'Intitulé trop long'),
  description: z.preprocess(emptyToNull, z.string().trim().max(200).nullable()),
  permissions: z.array(permissionSchema).min(1, 'Cochez au moins une permission'),
});
export type RoleInput = z.infer<typeof roleInputSchema>;

export const schoolRoleSchema = z.object({
  id: idSchema,
  key: z.string().nullable(), // rôle par défaut (FOUNDER, TEACHER…) ou null pour un rôle créé par l'école
  name: z.string(),
  description: z.string().nullable(),
  permissions: z.array(z.string()),
  locked: z.boolean(),
  memberCount: z.number().int().nonnegative(),
  /** L'utilisateur connecté peut-il modifier ou supprimer ce rôle ? */
  editable: z.boolean(),
  /** L'utilisateur connecté peut-il attribuer ce rôle à quelqu'un ? */
  assignable: z.boolean(),
});
export type SchoolRole = z.infer<typeof schoolRoleSchema>;

// ───────────────────────────── Personnel de l'école ─────────────────────────────

export const staffCreateSchema = z
  .object({
    fullName: fullNameSchema,
    email: optionalEmailSchema,
    phone: optionalPhoneSchema,
    roleId: idSchema,
  })
  .refine((v) => v.email !== null || v.phone !== null, needsContact);
export type StaffCreateInput = z.infer<typeof staffCreateSchema>;

export const staffUpdateSchema = z.object({
  roleId: idSchema,
  isActive: z.boolean(),
});
export type StaffUpdateInput = z.infer<typeof staffUpdateSchema>;

export const staffMemberSchema = z.object({
  id: idSchema, // id du rattachement à l'école
  userId: idSchema,
  fullName: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  role: z.object({ id: idSchema, name: z.string(), key: z.string().nullable() }),
  isActive: z.boolean(),
  mustChangePassword: z.boolean(),
  lastLoginAt: z.string().nullable(),
  /** L'utilisateur connecté peut-il modifier ce compte ? */
  manageable: z.boolean(),
  /** La personne est aussi rattachée à une autre école : son mot de passe ne se réinitialise pas ici. */
  sharedAccount: z.boolean(),
});
export type StaffMember = z.infer<typeof staffMemberSchema>;

// ───────────────────────────── Tableau de bord ─────────────────────────────

/** Synthèse du tableau de bord. `null` = non calculable, ou non autorisé pour ce rôle. */
export const dashboardSummarySchema = z.object({
  studentCount: z.number().int().nonnegative(),
  collectedTotal: z.number().int().nonnegative().nullable(), // FCFA encaissés (paiements confirmés, année en cours)
  outstandingTotal: z.number().int().nonnegative().nullable(), // reste à encaisser : module Paiements
  absencesToday: z.number().int().nonnegative().nullable(),
  setup: z
    .object({
      schoolInfo: z.boolean(),
      academicYear: z.boolean(),
      classes: z.boolean(),
      users: z.boolean(),
    })
    .nullable(), // null : la personne ne gère pas le paramétrage
});
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;
