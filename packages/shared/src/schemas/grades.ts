import { z } from 'zod';
import { gradeValueSchema, idSchema, isoDateSchema } from './common';

export const EVALUATION_TYPES = ['INTERROGATION', 'DEVOIR', 'COMPOSITION'] as const;
export const evaluationTypeSchema = z.enum(EVALUATION_TYPES);
export type EvaluationType = z.infer<typeof evaluationTypeSchema>;

/** Une évaluation : « Devoir n°1 de Maths, Tle D1, 1er trimestre ». */
export const evaluationInputSchema = z.object({
  classroomId: idSchema,
  subjectId: idSchema,
  periodId: idSchema,
  type: evaluationTypeSchema,
  index: z.number().int().min(1).max(20), // n° de l'interrogation / du devoir → I1, D2…
  date: isoDateSchema.nullable(),
});
export type EvaluationInput = z.infer<typeof evaluationInputSchema>;

/** Note d'un élève : valeur sur 20, ou absence à l'évaluation. */
export const gradeInputSchema = z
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
export type GradeInput = z.infer<typeof gradeInputSchema>;
