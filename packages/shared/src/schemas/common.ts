import { z } from 'zod';
import { isValidAmount } from '../money/format-fcfa';

export const idSchema = z.string().uuid();
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (AAAA-MM-JJ)');
export const isoDateTimeSchema = z.string().datetime({ offset: true });

/** Montant FCFA : entier positif ou nul, jamais de décimales. */
export const amountSchema = z
  .number()
  .int('Le montant doit être un nombre entier de FCFA')
  .nonnegative('Le montant ne peut pas être négatif')
  .refine(isValidAmount, 'Montant trop grand');

/** Note sur 20, deux décimales maximum. */
export const gradeValueSchema = z
  .number()
  .min(0, 'La note doit être entre 0 et 20')
  .max(20, 'La note doit être entre 0 et 20')
  .refine((v) => Math.round(v * 100) === Number((v * 100).toFixed(6)), 'Deux décimales maximum');

/** Champs de synchronisation portés par chaque enregistrement (CLAUDE.md §4). */
export const syncFieldsSchema = z.object({
  id: idSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  version: z.number().int().positive(),
  deletedAt: isoDateTimeSchema.nullable(),
});

export type SyncFields = z.infer<typeof syncFieldsSchema>;
