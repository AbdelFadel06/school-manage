import { useQuery } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  evaluationFormSchema,
  gradeFormSchema,
  gradeOptionsSchema,
  gradeProgressSchema,
  gradeSheetSchema,
  type EvaluationForm,
  type GradeForm,
} from '@ecole/shared';
import { activeSchoolId, db, type OutboxEntry } from '@/db/db';
import { cached } from '@/lib/cached';

export const GRADES_KEY = ['grades'] as const;

export const useGradeOptions = () =>
  useQuery({
    queryKey: [...GRADES_KEY, 'options'],
    queryFn: () => cached('grades:options', '/grades/options', (d) => gradeOptionsSchema.parse(d)),
  });

export const useGradeSheet = (classroomId: string, subjectId: string, periodId: string) =>
  useQuery({
    queryKey: [...GRADES_KEY, 'sheet', classroomId, subjectId, periodId],
    enabled: Boolean(periodId),
    queryFn: () =>
      cached(
        `grades:sheet:${classroomId}:${subjectId}:${periodId}`,
        `/grades/sheet?classroomId=${classroomId}&subjectId=${subjectId}&periodId=${periodId}`,
        (d) => gradeSheetSchema.parse(d),
      ),
  });

/** Matières incomplètes de la période (période proposée si absente). */
export const useGradeProgress = (periodId = '', enabled = true) =>
  useQuery({
    queryKey: [...GRADES_KEY, 'progress', periodId],
    enabled,
    queryFn: () =>
      cached(
        `grades:progress:${periodId}`,
        `/grades/progress${periodId ? `?periodId=${periodId}` : ''}`,
        (d) => gradeProgressSchema.parse(d),
      ),
  });

/** Évaluations et notes saisies sur ce téléphone, pas encore reçues par le serveur. */
export function usePendingGrades(): {
  evaluations: Array<{ entry: OutboxEntry; form: EvaluationForm }>;
  grades: Array<{ entry: OutboxEntry; form: GradeForm }>;
} {
  return (
    useLiveQuery(async () => {
      const schoolId = activeSchoolId();
      const entries = (
        await db.outbox.where('entity').anyOf('evaluation', 'grade').toArray()
      ).filter((e) => e.schoolId === schoolId);
      return {
        evaluations: entries.flatMap((entry) => {
          const form =
            entry.entity === 'evaluation' && evaluationFormSchema.safeParse(entry.payload);
          return form && form.success ? [{ entry, form: form.data }] : [];
        }),
        grades: entries.flatMap((entry) => {
          const form = entry.entity === 'grade' && gradeFormSchema.safeParse(entry.payload);
          return form && form.success ? [{ entry, form: form.data }] : [];
        }),
      };
    }, []) ?? { evaluations: [], grades: [] }
  );
}
