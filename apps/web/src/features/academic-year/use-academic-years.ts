import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { academicYearsSchema, type AcademicYearInput, type YearModeInput } from '@ecole/shared';
import { api } from '@/lib/api-client';

const YEARS_KEY = ['academic-years'] as const;

export function useAcademicYears() {
  return useQuery({
    queryKey: YEARS_KEY,
    queryFn: () => api('/academic-years', { schema: academicYearsSchema }),
  });
}

function useYearMutation<I>(mutationFn: (input: I) => Promise<void>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    // Même après un refus : l'écran se remet à jour (une autre personne a pu agir entre-temps).
    onSettled: async () => {
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['access', 'audit'] });
      await qc.invalidateQueries({ queryKey: YEARS_KEY });
    },
  });
}

export const useSaveYear = (id: string) =>
  useYearMutation((body: AcademicYearInput) =>
    api(`/academic-years/${id}`, { method: 'PUT', body }),
  );

/** Ouvre l'année suivante : rien à saisir, le serveur connaît son libellé. */
export const useCreateYear = () =>
  useYearMutation<void>(() => api('/academic-years', { method: 'POST' }));

export const useSetYearMode = () =>
  useYearMutation((body: YearModeInput) => api('/academic-years/mode', { method: 'PUT', body }));

export interface PeriodRef {
  yearId: string;
  periodId: string;
}

export const useLockPeriod = () =>
  useYearMutation(({ yearId, periodId }: PeriodRef) =>
    api(`/academic-years/${yearId}/periods/${periodId}/lock`, { method: 'POST' }),
  );

export const useUnlockPeriod = () =>
  useYearMutation(({ yearId, periodId, reason }: PeriodRef & { reason: string }) =>
    api(`/academic-years/${yearId}/periods/${periodId}/unlock`, {
      method: 'POST',
      body: { reason },
    }),
  );
