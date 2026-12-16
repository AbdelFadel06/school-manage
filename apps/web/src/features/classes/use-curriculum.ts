import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  curriculumSchema,
  type ClassroomCreate,
  type ClassroomUpdate,
  type ClassSubjectsInput,
  type Cycle,
  type ProgramInput,
} from '@ecole/shared';
import { api } from '@/lib/api-client';

const KEY = ['curriculum'] as const;

export function useCurriculum() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api('/curriculum', { schema: curriculumSchema }),
  });
}

function useCurriculumMutation<I>(mutationFn: (input: I) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    // Même après un refus : une autre personne a pu modifier le paramétrage entre-temps.
    onSettled: async () => {
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['access', 'audit'] });
      await qc.invalidateQueries({ queryKey: KEY });
    },
  });
}

export const useSetCycle = () =>
  useCurriculumMutation(({ cycle, on }: { cycle: Cycle; on: boolean }) =>
    api(`/curriculum/cycles/${cycle}`, { method: on ? 'PUT' : 'DELETE' }),
  );

export const useCreateClassroom = () =>
  useCurriculumMutation((body: ClassroomCreate) =>
    api('/curriculum/classrooms', { method: 'POST', body }),
  );

export const useCopyClassrooms = () =>
  useCurriculumMutation<void>(() => api('/curriculum/classrooms/copy', { method: 'POST' }));

export const useSaveClassroom = (id: string) =>
  useCurriculumMutation(
    async ({ info, subjects }: { info: ClassroomUpdate; subjects: ClassSubjectsInput }) => {
      await api(`/curriculum/classrooms/${id}`, { method: 'PUT', body: info });
      await api(`/curriculum/classrooms/${id}/subjects`, { method: 'PUT', body: subjects });
    },
  );

export const useDeleteClassroom = () =>
  useCurriculumMutation((id: string) => api(`/curriculum/classrooms/${id}`, { method: 'DELETE' }));

export const useSaveProgram = () =>
  useCurriculumMutation(
    async ({ program, gradeFormula }: { program: ProgramInput; gradeFormula: string | null }) => {
      await api('/curriculum/programs', { method: 'PUT', body: program });
      await api(`/curriculum/levels/${program.levelId}/formula`, {
        method: 'PUT',
        body: { gradeFormula },
      });
    },
  );
