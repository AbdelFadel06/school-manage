import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AuthUser, ChangePasswordInput, LoginInput } from '@ecole/shared';
import type { Permission } from '@ecole/shared/permissions';
import { api, ApiError } from '@/lib/api-client';
import { parseAuthUser } from './auth-guards';
import { readCachedUser, writeCachedUser } from './auth-storage';

export const ME_KEY = ['auth', 'me'] as const;

/** Utilisateur connecté, ou null. Hors ligne : dernier utilisateur connu. */
export function useCurrentUser() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async (): Promise<AuthUser | null> => {
      try {
        const user = await api('/auth/me', { schema: parseAuthUser });
        writeCachedUser(user);
        return user;
      } catch (error) {
        if (error instanceof ApiError && error.isOffline) return readCachedUser();
        if (error instanceof ApiError && error.status === 401) {
          writeCachedUser(null);
          return null;
        }
        throw error;
      }
    },
    staleTime: 5 * 60_000,
  });
}

/** Le rôle de l'utilisateur dans l'école active donne-t-il cette permission ? */
export function useCan() {
  const { data: user } = useCurrentUser();
  return (...permissions: Permission[]) =>
    Boolean(user && permissions.every((p) => user.permissions.includes(p)));
}

/** Remplace l'utilisateur en cache. Changement d'école : on vide les données de l'ancienne. */
function useSetUser() {
  const queryClient = useQueryClient();
  return (user: AuthUser, schoolChanged: boolean) => {
    writeCachedUser(user);
    if (schoolChanged) queryClient.clear();
    queryClient.setQueryData(ME_KEY, user);
  };
}

export function useLogin() {
  const setUser = useSetUser();
  return useMutation({
    mutationFn: (input: LoginInput) =>
      api('/auth/login', { method: 'POST', body: input, schema: parseAuthUser }),
    onSuccess: (user) => setUser(user, true),
  });
}

export function useSelectSchool() {
  const setUser = useSetUser();
  return useMutation({
    mutationFn: (schoolId: string) =>
      api('/auth/select-school', { method: 'POST', body: { schoolId }, schema: parseAuthUser }),
    onSuccess: (user) => setUser(user, true),
  });
}

export function useChangePassword() {
  const setUser = useSetUser();
  return useMutation({
    mutationFn: (input: ChangePasswordInput) =>
      api('/auth/change-password', { method: 'POST', body: input, schema: parseAuthUser }),
    onSuccess: (user) => setUser(user, false),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      writeCachedUser(null);
      queryClient.clear();
      queryClient.setQueryData(ME_KEY, null);
    },
  });
}
