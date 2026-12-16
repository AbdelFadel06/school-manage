import { z } from 'zod';
import { beninPhoneSchema } from '../phone/phone';
import { MATRICULE_PREFIX_REGEX } from '../students/matricule';
import { validateFormula } from '../grades/formula';
import { syncFieldsSchema } from './common';

export const gradeFormulaSchema = z.string().superRefine((value, ctx) => {
  const result = validateFormula(value);
  if (!result.ok) ctx.addIssue({ code: 'custom', message: result.message });
});

export const mentionThresholdSchema = z.object({
  min: z
    .number({ error: 'Note entre 0 et 20' })
    .min(0, 'Note entre 0 et 20')
    .max(20, 'Note entre 0 et 20'),
  label: z.string().trim().min(1, 'Libellé obligatoire').max(40, '40 caractères maximum'),
});

export const schoolInputSchema = z.object({
  name: z.string().trim().min(2, 'Nom trop court').max(120),
  matriculePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(MATRICULE_PREFIX_REGEX, '2 à 6 lettres ou chiffres, ex. CSB'),
  address: z.string().trim().max(200).nullable(),
  phone: beninPhoneSchema.nullable(),
  email: z.string().email('Adresse e-mail invalide').nullable(),
  logoUrl: z.string().url().nullable(),
  gradeFormula: gradeFormulaSchema,
  mentionThresholds: z.array(mentionThresholdSchema).min(1),
});

export const schoolSchema = schoolInputSchema.merge(syncFieldsSchema);
export type SchoolInput = z.infer<typeof schoolInputSchema>;
export type School = z.infer<typeof schoolSchema>;

/** Découpage de l'année : trimestres ou semestres. */
export const PERIOD_TYPES = ['TRIMESTER', 'SEMESTER'] as const;
export const periodTypeSchema = z.enum(PERIOD_TYPES);
export type PeriodType = z.infer<typeof periodTypeSchema>;
