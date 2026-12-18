import { z } from 'zod';
import { isIsoDate } from '../common/dates';
import { beninPhoneSchema } from '../phone/phone';
import { idSchema, isoDateSchema } from './common';

export const SEXES = ['M', 'F'] as const;
export const sexSchema = z.enum(SEXES, { error: 'Choisissez le sexe' });
export type Sex = z.infer<typeof sexSchema>;

export const GUARDIAN_RELATIONSHIPS = ['FATHER', 'MOTHER', 'GUARDIAN', 'OTHER'] as const;
export type GuardianRelationship = (typeof GUARDIAN_RELATIONSHIPS)[number];

export const ENROLLMENT_TYPES = ['NEW', 'RETURNING'] as const; // inscription / réinscription
export const ENROLLMENT_STATUSES = ['ACTIVE', 'TRANSFERRED', 'WITHDRAWN'] as const;

export const DEFAULT_NATIONALITY = 'Béninoise';

/** Texte facultatif : vide → null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères maximum`)
    .nullable()
    .transform((v) => v || null);

/** NPI (Numéro Personnel d'Identification) : 10 chiffres, facultatif. */
export const npiSchema = z
  .string()
  .nullable()
  .transform((v) => v?.replace(/\s/g, '') || null)
  .refine((v) => v === null || /^\d{10}$/.test(v), 'Le NPI compte 10 chiffres');

/** Parent ou tuteur, joint par SMS. */
export const guardianFormSchema = z.object({
  id: idSchema,
  relationship: z.enum(GUARDIAN_RELATIONSHIPS),
  fullName: z
    .string()
    .trim()
    .min(2, 'Nom du contact obligatoire')
    .max(120, '120 caractères maximum'),
  phone: beninPhoneSchema,
});
export type GuardianForm = z.infer<typeof guardianFormSchema>;

/**
 * Inscription ou modification d'un élève dans l'année en cours. Les identifiants sont
 * créés sur le téléphone (UUID v7) : la fiche peut être saisie hors ligne.
 */
export const studentFormSchema = z.object({
  id: idSchema,
  lastName: z
    .string()
    .trim()
    .min(1, 'Nom obligatoire')
    .max(80, '80 caractères maximum')
    .transform((v) => v.toLocaleUpperCase('fr')),
  firstNames: z.string().trim().min(1, 'Prénoms obligatoires').max(120, '120 caractères maximum'),
  sex: sexSchema,
  birthDate: z.string().superRefine((v, ctx) => {
    const message = !v
      ? 'Date de naissance obligatoire'
      : !isIsoDate(v)
        ? 'Date invalide (JJ/MM/AAAA)'
        : v < '1990-01-01'
          ? 'Date trop ancienne'
          : null;
    if (message) ctx.addIssue({ code: 'custom', message });
  }),
  birthPlace: z.string().trim().min(2, 'Lieu obligatoire').max(80, '80 caractères maximum'),
  nationality: z.string().trim().min(2, 'Nationalité obligatoire').max(40),
  npi: npiSchema,
  previousSchool: optionalText(120),
  /** Allergies, asthme, drépanocytose… : visible seulement avec le droit « contacts ». */
  medicalNotes: optionalText(300),
  classroomId: idSchema,
  repeating: z.boolean(),
  guardians: z
    .array(guardianFormSchema)
    .min(1, 'Indiquez au moins un parent ou tuteur')
    .max(3, '3 contacts au maximum')
    .refine(
      (list) => new Set(list.map((g) => g.phone)).size === list.length,
      'Le même numéro apparaît deux fois',
    ),
});
export type StudentFormInput = z.input<typeof studentFormSchema>;
export type StudentForm = z.output<typeof studentFormSchema>;

// ───────────── Lecture ─────────────

export const studentRowSchema = z.object({
  id: idSchema,
  matricule: z.string().nullable(),
  lastName: z.string(),
  firstNames: z.string(),
  sex: sexSchema,
  birthDate: isoDateSchema.nullable(),
  classroomId: idSchema,
  type: z.enum(ENROLLMENT_TYPES),
  repeating: z.boolean(),
  photoUrl: z.string().nullable(),
});
export type StudentRow = z.infer<typeof studentRowSchema>;

export const studentListSchema = z.object({
  yearLabel: z.string().nullable(),
  classrooms: z.array(
    z.object({ id: idSchema, name: z.string(), capacity: z.number().nullable() }),
  ),
  students: z.array(studentRowSchema),
  /** Élèves de l'année précédente pas encore réinscrits (0 sans année précédente). */
  toReenroll: z.number().int(),
});
export type StudentList = z.infer<typeof studentListSchema>;

export const studentDetailSchema = z.object({
  id: idSchema,
  version: z.number(),
  matricule: z.string().nullable(),
  lastName: z.string(),
  firstNames: z.string(),
  sex: sexSchema,
  birthDate: isoDateSchema.nullable(),
  birthPlace: z.string().nullable(),
  nationality: z.string(),
  npi: z.string().nullable(),
  previousSchool: z.string().nullable(),
  /** null aussi sans le droit « contacts ». */
  medicalNotes: z.string().nullable(),
  /** Adresse versionnée de la photo (cache), ou null. */
  photoUrl: z.string().nullable(),
  enrollment: z
    .object({
      classroomId: idSchema,
      classroomName: z.string(),
      type: z.enum(ENROLLMENT_TYPES),
      repeating: z.boolean(),
      enrolledOn: isoDateSchema,
    })
    .nullable(),
  /** Pas inscrit cette année : sa dernière classe, pour le réinscrire. */
  lastEnrollment: z.object({ yearLabel: z.string(), classroomName: z.string() }).nullable(),
  /** Vide sans le droit « contacts ». */
  guardians: z.array(
    z.object({
      id: idSchema,
      relationship: z.enum(GUARDIAN_RELATIONSHIPS),
      fullName: z.string(),
      phone: z.string(),
    }),
  ),
  canSeeContacts: z.boolean(),
});
export type StudentDetail = z.infer<typeof studentDetailSchema>;

// ───────────── Réinscription ─────────────

/** Réinscription d'un élève de l'année précédente dans une classe de l'année en cours. */
export const reenrollFormSchema = z.object({
  studentId: idSchema,
  classroomId: idSchema,
  repeating: z.boolean(),
});
export type ReenrollForm = z.infer<typeof reenrollFormSchema>;

/** Élève de l'an dernier, tel qu'affiché. */
export const previousStudentSchema = z.object({
  id: idSchema,
  matricule: z.string().nullable(),
  lastName: z.string(),
  firstNames: z.string(),
  sex: sexSchema,
  birthDate: isoDateSchema.nullable(),
});
export type PreviousStudent = z.infer<typeof previousStudentSchema>;

/**
 * Saisie gardée sur le téléphone : la réinscription et de quoi afficher l'élève
 * avant l'envoi (`student` n'est pas lu par le serveur).
 */
export const reenrollPayloadSchema = reenrollFormSchema.extend({ student: previousStudentSchema });
export type ReenrollPayload = z.infer<typeof reenrollPayloadSchema>;

const classRefSchema = z.object({
  id: idSchema,
  levelId: idSchema,
  seriesId: idSchema.nullable(),
  name: z.string(),
});

export const reenrollmentDataSchema = z.object({
  yearLabel: z.string().nullable(),
  previousYearLabel: z.string().nullable(),
  levels: z.array(z.object({ id: idSchema, name: z.string(), order: z.number() })),
  /** Classes de l'année en cours. */
  classrooms: z.array(
    classRefSchema.extend({ capacity: z.number().nullable(), count: z.number().int() }),
  ),
  /** Classes de l'année précédente et leurs élèves pas encore réinscrits. */
  sources: z.array(classRefSchema.extend({ students: z.array(previousStudentSchema) })),
});
export type ReenrollmentData = z.infer<typeof reenrollmentDataSchema>;

// ───────────── Photo ─────────────

/** Photo d'identité : carrée, JPEG (imprimable sur les bulletins PDF), réduite sur le téléphone. */
export const PHOTO_SIDE = 320;
export const PHOTO_MAX_BYTES = 60 * 1024;

/** Nouvelle photo (data URL JPEG) ou null pour la retirer. */
export const studentPhotoSchema = z.object({
  dataUrl: z
    .string()
    .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/, 'Photo JPEG attendue')
    .max(Math.ceil((PHOTO_MAX_BYTES * 4) / 3) + 40, 'Photo trop lourde (60 Ko maximum)')
    .nullable(),
});
export type StudentPhoto = z.infer<typeof studentPhotoSchema>;
