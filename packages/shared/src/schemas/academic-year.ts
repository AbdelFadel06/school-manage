import { z } from 'zod';
import { isIsoDate } from '../common/dates';
import { firstYearOf } from '../school-year/lifecycle';
import { checkPeriods, PERIOD_COUNT } from '../school-year/periods';
import { idSchema, isoDateSchema, isoDateTimeSchema } from './common';
import { periodTypeSchema } from './school';

/** Date facultative : une case vide devient null. Refuse une date impossible (31 février). */
const optionalDateSchema = z
  .string()
  .nullable()
  .transform((v) => v || null)
  // `abort` : les contrôles entre dates (ordre, chevauchement) attendent des dates complètes.
  .refine((v) => v === null || isIsoDate(v), {
    error: 'Date invalide (JJ/MM/AAAA)',
    abort: true,
  });

const academicYearShape = z.object({
  startDate: optionalDateSchema,
  endDate: optionalDateSchema,
  periodType: periodTypeSchema,
  periods: z
    .array(z.object({ startDate: optionalDateSchema, endDate: optionalDateSchema }))
    .min(2)
    .max(3),
});

/**
 * Dates d'une année et de ses périodes, toutes facultatives : l'école les complète
 * quand elle les connaît. Le libellé (« 2026-2027 ») est fixé à la création.
 */
export const academicYearInputFor = (label: string) =>
  academicYearShape.superRefine((year, ctx) => {
    const add = (message: string, ...path: (string | number)[]) =>
      ctx.addIssue({ code: 'custom', message, path });
    const first = firstYearOf(label);
    if (year.startDate && !year.startDate.startsWith(`${first}-`))
      add(`La rentrée ${label} a lieu en ${first}`, 'startDate');
    if (year.endDate && !year.endDate.startsWith(`${first + 1}-`))
      add(`L’année ${label} se termine en ${first + 1}`, 'endDate');
    if (year.periods.length !== PERIOD_COUNT[year.periodType])
      add('Nombre de périodes incorrect', 'periods');
    for (const issue of checkPeriods(year, year.periods))
      add(issue.message, 'periods', issue.index, issue.field);
  });

/** Forme seule (entrée de l'API) : le contrôle complet se fait avec le libellé de l'année. */
export const academicYearInputSchema = academicYearShape;
export type AcademicYearInput = z.output<typeof academicYearShape>;

/** Déverrouiller une période rouvre la saisie des notes : le motif est inscrit au journal. */
export const periodUnlockSchema = z.object({
  reason: z.string().trim().min(3, 'Indiquez le motif').max(200, '200 caractères maximum'),
});
export type PeriodUnlockInput = z.infer<typeof periodUnlockSchema>;

export const academicPeriodSchema = z.object({
  id: idSchema,
  index: z.number().int(),
  label: z.string(),
  startDate: isoDateSchema.nullable(),
  endDate: isoDateSchema.nullable(),
  /** Au moins une note saisie. */
  hasGrades: z.boolean(),
  lockedAt: isoDateTimeSchema.nullable(),
  lockedByName: z.string().nullable(),
});
export type AcademicPeriod = z.infer<typeof academicPeriodSchema>;

export const academicYearSchema = z.object({
  id: idSchema,
  label: z.string(),
  startDate: isoDateSchema.nullable(),
  endDate: isoDateSchema.nullable(),
  periodType: periodTypeSchema,
  isCurrent: z.boolean(),
  /** Des évaluations existent : le découpage (trimestres / semestres) ne change plus. */
  hasEvaluations: z.boolean(),
  periods: z.array(academicPeriodSchema),
});
export type AcademicYear = z.infer<typeof academicYearSchema>;

/** Ouverture de l'année suivante : automatique (à la date choisie) ou à la main. */
export const YEAR_MODES = ['AUTO', 'MANUAL'] as const;
export const yearModeInputSchema = z.object({
  mode: z.enum(YEAR_MODES),
  /** Date d'ouverture choisie ; absente : inchangée. */
  openDate: isoDateSchema.refine(isIsoDate, 'Date invalide (JJ/MM/AAAA)').optional(),
});
export type YearModeInput = z.infer<typeof yearModeInputSchema>;
export type YearMode = YearModeInput['mode'];

export const academicYearsSchema = z.object({
  mode: z.enum(YEAR_MODES),
  /** Libellé de l'année à créer à la main ; null tant que la dernière n'est pas terminée. */
  nextLabel: z.string().nullable(),
  /** Date d'ouverture prévue de l'année suivante (null : aucune année). */
  openDate: isoDateSchema.nullable(),
  years: z.array(academicYearSchema),
});
export type AcademicYears = z.infer<typeof academicYearsSchema>;
