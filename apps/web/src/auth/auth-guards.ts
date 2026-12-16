import type { AuthUser } from '@ecole/shared';

// Vérification légère de l'utilisateur renvoyé par l'API, sans zod :
// ce code est dans le bundle initial, qui doit rester sous 200 Ko gzip.
// (zod reste utilisé dans les formulaires, chargés à la demande.)

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null;
const isString = (v: unknown): v is string => typeof v === 'string';
const isNullableString = (v: unknown): v is string | null => v === null || typeof v === 'string';
const fail = (): never => {
  throw new Error('Réponse inattendue du serveur');
};

export function parseAuthUser(data: unknown): AuthUser {
  if (!isObj(data)) return fail();
  const u = data;
  if (
    !isString(u.id) ||
    !isString(u.fullName) ||
    !isNullableString(u.email) ||
    !isNullableString(u.phone) ||
    typeof u.mustChangePassword !== 'boolean' ||
    typeof u.isPlatformAdmin !== 'boolean' ||
    !Array.isArray(u.permissions) ||
    !u.permissions.every(isString) ||
    !Array.isArray(u.memberships)
  ) {
    return fail();
  }

  let school: AuthUser['school'] = null;
  if (u.school !== null) {
    if (!isObj(u.school) || !isString(u.school.id) || !isString(u.school.name)) return fail();
    school = { id: u.school.id, name: u.school.name };
  }
  let role: AuthUser['role'] = null;
  if (u.role !== null) {
    if (
      !isObj(u.role) ||
      !isString(u.role.id) ||
      !isString(u.role.name) ||
      !isNullableString(u.role.key)
    )
      return fail();
    role = { id: u.role.id, name: u.role.name, key: u.role.key };
  }
  const memberships = u.memberships.map((m: unknown) => {
    if (!isObj(m) || !isString(m.schoolId) || !isString(m.schoolName) || !isString(m.roleName))
      return fail();
    return { schoolId: m.schoolId, schoolName: m.schoolName, roleName: m.roleName };
  });

  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone,
    mustChangePassword: u.mustChangePassword,
    isPlatformAdmin: u.isPlatformAdmin,
    school,
    role,
    permissions: u.permissions,
    memberships,
  };
}
