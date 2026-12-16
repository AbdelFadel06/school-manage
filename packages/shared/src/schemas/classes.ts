import { z } from 'zod';
import { idSchema } from './common';
import { gradeFormulaSchema } from './school';

/** Cycles du système éducatif béninois. */
export const CYCLES = ['MATERNELLE', 'PRIMAIRE', 'SECONDAIRE_1', 'SECONDAIRE_2'] as const;
export const cycleSchema = z.enum(CYCLES);
export type Cycle = z.infer<typeof cycleSchema>;

/** Coefficient entier ; le catalogue officiel va de 1 à 6. */
export const MAX_COEFFICIENT = 10;
const coefficientSchema = z
  .number({ error: 'Coefficient obligatoire' })
  .int('Nombre entier')
  .min(1, 'De 1 à 10')
  .max(MAX_COEFFICIENT, 'De 1 à 10');

const classroomShape = {
  name: z.string().trim().min(1, 'Nom obligatoire').max(30, '30 caractères maximum'),
  capacity: z
    .number({ error: 'Nombre d’élèves' })
    .int('Nombre entier')
    .min(1, 'Au moins 1')
    .max(500, '500 au maximum')
    .nullable(),
};

/** Nouvelle classe de l'année en cours. La série (code) est exigée au 2nd cycle par l'API. */
export const classroomCreateSchema = z.object({
  ...classroomShape,
  levelId: idSchema,
  seriesCode: z.string().trim().toUpperCase().min(1).max(5).nullable(),
});
export type ClassroomCreate = z.infer<typeof classroomCreateSchema>;

/** Le niveau et la série ne changent pas : notes et frais en dépendent. */
export const classroomUpdateSchema = z.object({
  ...classroomShape,
  mainTeacherId: idSchema.nullable(),
});
export type ClassroomUpdate = z.infer<typeof classroomUpdateSchema>;

const unique = <T>(items: readonly T[], key: (item: T) => string) =>
  new Set(items.map(key)).size === items.length;

/** Enseignants d'une classe et exceptions de coefficient (null : coefficient du niveau). */
export const classSubjectsInputSchema = z.object({
  subjects: z
    .array(
      z.object({
        subjectId: idSchema,
        teacherId: idSchema.nullable(),
        coefficientOverride: coefficientSchema.nullable(),
      }),
    )
    .max(40)
    .refine((list) => unique(list, (s) => s.subjectId), 'Matière en double'),
});
export type ClassSubjectsInput = z.infer<typeof classSubjectsInputSchema>;

/** Matières et coefficients d'un niveau (+ série) : la liste envoyée remplace la précédente. */
export const programInputSchema = z.object({
  levelId: idSchema,
  seriesId: idSchema.nullable(),
  subjects: z
    .array(
      z.object({
        name: z.string().trim().min(2, 'Nom obligatoire').max(60, '60 caractères maximum'),
        coefficient: coefficientSchema,
      }),
    )
    .max(40, '40 matières maximum')
    .superRefine((list, ctx) => {
      const seen = new Set<string>();
      list.forEach(({ name }, i) => {
        const key = name.toLocaleLowerCase('fr');
        if (seen.has(key))
          ctx.addIssue({
            code: 'custom',
            message: 'Matière déjà dans la liste',
            path: [i, 'name'],
          });
        seen.add(key);
      });
    }),
});
export type ProgramInput = z.infer<typeof programInputSchema>;

export const levelFormulaInputSchema = z.object({
  gradeFormula: gradeFormulaSchema.nullable(), // null = formule de l'établissement
});
export type LevelFormulaInput = z.infer<typeof levelFormulaInputSchema>;

// ───────────── Lecture : tout le paramétrage pédagogique de l'école, en une fois ─────────────

export const levelSchema = z.object({
  id: idSchema,
  name: z.string(),
  cycle: cycleSchema,
  gradeFormula: z.string().nullable(),
});
export type Level = z.infer<typeof levelSchema>;

export const classroomSchema = z.object({
  id: idSchema,
  name: z.string(),
  levelId: idSchema,
  seriesId: idSchema.nullable(),
  capacity: z.number().nullable(),
  mainTeacherId: idSchema.nullable(),
  studentCount: z.number(),
  /** Seulement les matières avec un enseignant ou une exception de coefficient. */
  subjects: z.array(
    z.object({
      subjectId: idSchema,
      teacherId: idSchema.nullable(),
      coefficientOverride: z.number().nullable(),
    }),
  ),
});
export type Classroom = z.infer<typeof classroomSchema>;

export const programSchema = z.object({
  levelId: idSchema,
  seriesId: idSchema.nullable(),
  subjects: z.array(z.object({ subjectId: idSchema, coefficient: z.number() })),
});
export type Program = z.infer<typeof programSchema>;

export const curriculumSchema = z.object({
  /** Année en cours ; null : aucune année ouverte (mode manuel). */
  yearLabel: z.string().nullable(),
  /** Année dont les classes peuvent être reprises (l'année en cours n'en a pas encore). */
  copyFrom: z.string().nullable(),
  schoolFormula: z.string(),
  levels: z.array(levelSchema),
  series: z.array(z.object({ id: idSchema, code: z.string() })),
  subjects: z.array(z.object({ id: idSchema, name: z.string() })),
  programs: z.array(programSchema),
  classrooms: z.array(classroomSchema),
  teachers: z.array(z.object({ id: idSchema, name: z.string() })),
});
export type Curriculum = z.infer<typeof curriculumSchema>;
