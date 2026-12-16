import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  schoolSettingsSchema,
  type GradingSettingsInput,
  type LogoUploadInput,
  type SchoolProfileInput,
  type SchoolSettings,
} from '@ecole/shared';
import { api } from '@/lib/api-client';
import { ME_KEY } from '@/auth/use-auth';

export const SCHOOL_SETTINGS_KEY = ['school', 'settings'] as const;

export function useSchoolSettings() {
  return useQuery({
    queryKey: SCHOOL_SETTINGS_KEY,
    queryFn: () => api('/school/settings', { schema: schoolSettingsSchema }),
  });
}

function useSettingsMutation<I>(method: 'PATCH' | 'PUT' | 'DELETE', path: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: I) =>
      api(path, {
        method,
        body: method === 'DELETE' ? undefined : input,
        schema: schoolSettingsSchema,
      }),
    onSuccess: (settings: SchoolSettings) => {
      qc.setQueryData(SCHOOL_SETTINGS_KEY, settings);
      // Le nom de l'école figure dans l'en-tête (session).
      void qc.invalidateQueries({ queryKey: ME_KEY });
    },
  });
}

export const useUpdateProfile = () =>
  useSettingsMutation<SchoolProfileInput>('PATCH', '/school/profile');
export const useUpdateGrading = () =>
  useSettingsMutation<GradingSettingsInput>('PATCH', '/school/grading');
export const useUploadLogo = () => useSettingsMutation<LogoUploadInput>('PUT', '/school/logo');
export const useRemoveLogo = () => useSettingsMutation<void>('DELETE', '/school/logo');
