import { describe, expect, it } from 'vitest';
import {
  canDelegateRole,
  canGrantPermissions,
  DEFAULT_ROLE_KEYS,
  DEFAULT_ROLES,
  expandPermissions,
  isPermission,
  PERMISSIONS,
} from './permissions';

const role = (key: string | null) => {
  const found = DEFAULT_ROLES.find((r) => r.key === key);
  if (!found) throw new Error(key ?? 'null');
  return found;
};

describe('permissions', () => {
  it('ont des clés uniques', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });

  it('reconnaissent une permission valide', () => {
    expect(isPermission('payments.collect')).toBe(true);
    expect(isPermission('payments.steal')).toBe(false);
    expect(isPermission(42)).toBe(false);
  });

  it('ajoutent les permissions impliquées', () => {
    expect(expandPermissions(['payments.cancel'])).toEqual([
      'students.view',
      'payments.view',
      'payments.collect',
      'payments.cancel',
    ]);
    expect(expandPermissions(['grades.edit.all'])).toEqual([
      'grades.view.all',
      'grades.view.assigned',
      'grades.edit.all',
      'grades.edit.assigned',
    ]);
  });
});

describe('rôles par défaut', () => {
  it('couvrent tous les rôles prévus, sans doublon', () => {
    expect(DEFAULT_ROLES.map((r) => r.key)).toEqual([...DEFAULT_ROLE_KEYS]);
    expect(new Set(DEFAULT_ROLES.map((r) => r.name)).size).toBe(DEFAULT_ROLES.length);
  });

  it('sont déjà complets (permissions impliquées incluses)', () => {
    for (const r of DEFAULT_ROLES)
      expect(expandPermissions(r.permissions)).toEqual([...r.permissions]);
  });

  it('seul le Promoteur est verrouillé', () => {
    expect(DEFAULT_ROLES.filter((r) => r.locked).map((r) => r.key)).toEqual(['FOUNDER']);
  });

  it("séparent l'encaissement de l'annulation", () => {
    expect(role('CASHIER').permissions).toContain('payments.collect');
    expect(role('CASHIER').permissions).not.toContain('payments.cancel');
    expect(role('ACCOUNTANT').permissions).toContain('payments.cancel');
  });

  it("limitent l'enseignant à ses classes", () => {
    const p = role('TEACHER').permissions;
    expect(p).toContain('grades.edit.assigned');
    expect(p).not.toContain('grades.view.all');
    expect(p).not.toContain('payments.view');
    expect(p).not.toContain('students.contacts');
  });
});

describe('délégation', () => {
  it('le directeur gère un comptable mais pas un promoteur', () => {
    expect(canDelegateRole(role('DIRECTOR'), role('ACCOUNTANT'))).toBe(true);
    expect(canDelegateRole(role('DIRECTOR'), role('FOUNDER'))).toBe(false);
    expect(canDelegateRole(role('FOUNDER'), role('FOUNDER'))).toBe(true);
  });

  it("personne ne donne une permission qu'il n'a pas", () => {
    const secretary = role('SECRETARY');
    expect(canDelegateRole(secretary, role('ACCOUNTANT'))).toBe(false);
    expect(canGrantPermissions(secretary, ['students.view'])).toBe(true);
    expect(canGrantPermissions(secretary, ['payments.view'])).toBe(false);
  });

  it('un rôle personnalisé suit la même règle', () => {
    const custom = { key: null, permissions: ['students.view', 'payments.view'] };
    expect(canDelegateRole(role('DIRECTOR'), custom)).toBe(true);
    expect(canDelegateRole(role('CASHIER'), custom)).toBe(true);
    expect(canDelegateRole(role('SUPERVISOR'), custom)).toBe(false);
  });
});
