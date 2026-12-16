import { z } from 'zod';
import { gradeFormulaSchema, mentionThresholdSchema } from './school';
import { optionalEmailSchema, optionalPhoneSchema } from './users';

/** Paramétrage › Établissement : ce que l'école renseigne elle-même (le préfixe reste à la plateforme). */
export const schoolProfileInputSchema = z.object({
  name: z.string().trim().min(2, 'Nom trop court').max(120, '120 caractères maximum'),
  address: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(200, '200 caractères maximum').nullable(),
  ),
  phone: optionalPhoneSchema,
  email: optionalEmailSchema,
});
export type SchoolProfileInput = z.infer<typeof schoolProfileInputSchema>;

export const MAX_MENTIONS = 8;

/** Formule de la moyenne par matière et seuils des mentions. */
export const gradingSettingsInputSchema = z.object({
  gradeFormula: z.string().trim().min(1, 'Formule obligatoire').pipe(gradeFormulaSchema),
  mentionThresholds: z
    .array(mentionThresholdSchema)
    .min(1, 'Au moins une mention')
    .max(MAX_MENTIONS, `${MAX_MENTIONS} mentions maximum`)
    .superRefine((list, ctx) => {
      const seen = new Set<number>();
      list.forEach((m, i) => {
        if (seen.has(m.min))
          ctx.addIssue({
            code: 'custom',
            message: 'Deux mentions ne peuvent pas avoir le même seuil',
            path: [i, 'min'],
          });
        seen.add(m.min);
      });
    })
    // Rangées de la plus haute à la plus basse, comme sur le bulletin.
    .transform((list) => [...list].sort((a, b) => b.min - a.min)),
});
export type GradingSettingsInput = z.infer<typeof gradingSettingsInputSchema>;

export const schoolSettingsSchema = z.object({
  id: z.string(),
  name: z.string(),
  matriculePrefix: z.string(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  /** Adresse du logo, versionnée (cache), ou null. */
  logoUrl: z.string().nullable(),
  gradeFormula: z.string(),
  mentionThresholds: z.array(mentionThresholdSchema),
});
export type SchoolSettings = z.infer<typeof schoolSettingsSchema>;

/** Logo : PNG ou JPEG, réduit dans le navigateur avant l'envoi. */
export const LOGO_MAX_BYTES = 150 * 1024;
export const LOGO_MAX_SIDE = 320;
export const logoUploadSchema = z.object({
  dataUrl: z
    .string()
    .regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/, 'Image PNG ou JPEG attendue')
    .max(Math.ceil((LOGO_MAX_BYTES * 4) / 3) + 40, 'Image trop lourde (150 Ko maximum)'),
});
export type LogoUploadInput = z.infer<typeof logoUploadSchema>;
