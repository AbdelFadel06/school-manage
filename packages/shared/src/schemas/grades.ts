import { z } from 'zod';
import { gradeValueSchema, idSchema, isoDateSchema } from './common';

export const EVALUATION_TYPES = ['INTERROGATION', 'DEVOIR', 'COMPOSITION'] as const;
export const evaluationTypeSchema = z.enum(EVALUATION_TYPES);
export type EvaluationType = z.infer<typeof evaluationTypeSchema>;
/** Lettre de la formule : I, D, C. */
export const EVALUATION_LETTER: Record<EvaluationType, 'I' | 'D' | 'C'> = {
  INTERROGATION: 'I',
  DEVOIR: 'D',
  COMPOSITION: 'C',
};

// ───────────── Écritures (file de synchronisation) ─────────────

/** Nouvelle évaluation, créée sur le téléphone. Le numéro (I1, I2…) est donné par le serveur. */
export const evaluationFormSchema = z.object({
  id: idSchema,
  classroomId: idSchema,
  subjectId: idSchema,
  periodId: idSchema,
  type: evaluationTypeSchema,
  date: isoDateSchema.nullable(),
});
export type EvaluationForm = z.infer<typeof evaluationFormSchema>;

/**
 * Note d'un élève à une évaluation. `value` null : pas de note (effacée, ou absent si `absent`).
 * Sur 20, deux décimales au plus.
 */
export const gradeFormSchema = z
  .object({
    evaluationId: idSchema,
    studentId: idSchema,
    value: gradeValueSchema.nullable(),
    absent: z.boolean(),
  })
  .refine((g) => !(g.absent && g.value !== null), {
    message: 'Un élève absent ne peut pas avoir de note',
    path: ['value'],
  });
export type GradeForm = z.infer<typeof gradeFormSchema>;

// ───────────── Lectures ─────────────

/** Classes et matières où l'utilisateur peut voir (et peut-être saisir) des notes. */
export const gradeOptionsSchema = z.object({
  yearLabel: z.string().nullable(),
  periods: z.array(
    z.object({
      id: idSchema,
      label: z.string(),
      startDate: isoDateSchema.nullable(),
      locked: z.boolean(),
    }),
  ),
  classrooms: z.array(
    z.object({
      id: idSchema,
      name: z.string(),
      subjects: z.array(z.object({ id: idSchema, name: z.string(), canEdit: z.boolean() })),
    }),
  ),
});
export type GradeOptions = z.infer<typeof gradeOptionsSchema>;

/** Grille d'une classe, d'une matière et d'une période. */
export const gradeSheetSchema = z.object({
  classroom: z.object({ id: idSchema, name: z.string() }),
  subject: z.object({ id: idSchema, name: z.string() }),
  period: z.object({ id: idSchema, label: z.string(), locked: z.boolean() }),
  /** Formule de la moyenne (niveau, sinon établissement). */
  formula: z.string(),
  canEdit: z.boolean(),
  evaluations: z.array(
    z.object({
      id: idSchema,
      type: evaluationTypeSchema,
      index: z.number().int(),
      date: isoDateSchema.nullable(),
    }),
  ),
  students: z.array(
    z.object({
      id: idSchema,
      matricule: z.string().nullable(),
      lastName: z.string(),
      firstNames: z.string(),
    }),
  ),
  grades: z.array(
    z.object({
      evaluationId: idSchema,
      studentId: idSchema,
      value: z.number().nullable(),
      absent: z.boolean(),
      version: z.number().int(),
    }),
  ),
});
export type GradeSheet = z.infer<typeof gradeSheetSchema>;
