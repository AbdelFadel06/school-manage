import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  auditPageSchema,
  createdAccountSchema,
  platformSchoolDetailSchema,
  type MembershipActiveInput,
  type PlatformAdminAddInput,
  type PlatformSchoolUpdateInput,
  type PlatformSuspendInput,
  platformSchoolSchema,
  schoolRoleSchema,
  staffMemberSchema,
  type PlatformSchoolCreateInput,
  type RoleInput,
  type StaffCreateInput,
  type StaffUpdateInput,
} from '@ecole/shared';
import { api } from '@/lib/api-client';

const KEYS = {
  schools: ['platform', 'schools'] as const,
  roles: ['access', 'roles'] as const,
  staff: ['access', 'staff'] as const,
};

// ── Plateforme ──

export function usePlatformSchools() {
  return useQuery({
    queryKey: KEYS.schools,
    queryFn: () => api('/platform/schools', { schema: z.array(platformSchoolSchema) }),
  });
}

export function useCreateSchool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PlatformSchoolCreateInput) =>
      api('/platform/schools', { method: 'POST', body: input, schema: createdAccountSchema }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEYS.schools }),
  });
}

export function usePlatformSchool(id: string) {
  return useQuery({
    queryKey: [...KEYS.schools, id],
    queryFn: () => api(`/platform/schools/${id}`, { schema: platformSchoolDetailSchema }),
  });
}

/** Toute action plateforme rafraîchit les écoles et le journal. */
function usePlatformMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['platform'] });
    },
  });
}

export const useUpdateSchool = (id: string) =>
  usePlatformMutation((input: PlatformSchoolUpdateInput) =>
    api(`/platform/schools/${id}`, { method: 'PATCH', body: input }),
  );
export const useSuspendSchool = (id: string) =>
  usePlatformMutation((input: PlatformSuspendInput) =>
    api(`/platform/schools/${id}/suspend`, { method: 'POST', body: input }),
  );
export const useReactivateSchool = (id: string) =>
  usePlatformMutation(() => api(`/platform/schools/${id}/reactivate`, { method: 'POST' }));
export const useAddManager = (id: string) =>
  usePlatformMutation((input: PlatformAdminAddInput) =>
    api(`/platform/schools/${id}/managers`, {
      method: 'POST',
      body: input,
      schema: createdAccountSchema,
    }),
  );
export const useSetManagerActive = () =>
  usePlatformMutation(({ id, input }: { id: string; input: MembershipActiveInput }) =>
    api(`/platform/memberships/${id}`, { method: 'PATCH', body: input }),
  );
export const useResetManagerPassword = () =>
  usePlatformMutation((membershipId: string) =>
    api(`/platform/memberships/${membershipId}/reset-password`, {
      method: 'POST',
      schema: createdAccountSchema,
    }),
  );

// ── Journal d'audit ──

/** Journal paginé : `scope` « school » (école active) ou « platform ». */
export function useAuditLog(scope: 'school' | 'platform') {
  const path = scope === 'school' ? '/audit' : '/platform/audit';
  return useInfiniteQuery({
    queryKey: [scope === 'school' ? 'access' : 'platform', 'audit'],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      api(pageParam ? `${path}?cursor=${pageParam}` : path, { schema: auditPageSchema }),
    getNextPageParam: (last) => last.nextCursor,
  });
}

// ── Rôles ──
// `base` : « /roles » (école active) ou « /platform/schools/:id/roles » (aide de la plateforme).

export const SCHOOL_ROLES = '/roles';
export const platformRolesPath = (schoolId: string) => `/platform/schools/${schoolId}/roles`;
const rolesKey = (base: string) =>
  base === SCHOOL_ROLES ? KEYS.roles : ['platform', 'roles', base];

export function useRoles(base: string = SCHOOL_ROLES) {
  return useQuery({
    queryKey: rolesKey(base),
    queryFn: () => api(base, { schema: z.array(schoolRoleSchema) }),
  });
}

export function useSaveRole(base: string = SCHOOL_ROLES) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: RoleInput }) =>
      id
        ? api(`${base}/${id}`, { method: 'PATCH', body: input })
        : api(base, { method: 'POST', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rolesKey(base) });
      void qc.invalidateQueries({ queryKey: ['access'] });
    },
  });
}

export function useDeleteRole(base: string = SCHOOL_ROLES) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`${base}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rolesKey(base) });
      void qc.invalidateQueries({ queryKey: ['access'] });
    },
  });
}

// ── Personnel ──

export function useStaff() {
  return useQuery({
    queryKey: KEYS.staff,
    queryFn: () => api('/staff', { schema: z.array(staffMemberSchema) }),
  });
}

export function useCreateStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: StaffCreateInput) =>
      api('/staff', { method: 'POST', body: input, schema: createdAccountSchema }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['access'] }),
  });
}

export function useUpdateStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: StaffUpdateInput }) =>
      api(`/staff/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['access'] }),
  });
}

export function useResetPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api(`/staff/${id}/reset-password`, { method: 'POST', schema: createdAccountSchema }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEYS.staff }),
  });
}
