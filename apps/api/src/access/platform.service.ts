import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DEFAULT_GRADE_FORMULA,
  DEFAULT_MENTION_THRESHOLDS,
  uuidv7,
  type CreatedAccount,
  type MembershipActiveInput,
  type PlatformAdminAddInput,
  type PlatformSchool,
  type PlatformSchoolCreateInput,
  type PlatformSchoolDetail,
  type PlatformSchoolUpdateInput,
  type PlatformSuspendInput,
} from '@ecole/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SessionUser } from '../auth/auth.types.js';
import { audit } from '../audit/audit.js';
import {
  assertSchoolKeepsManager,
  createDefaultRoles,
  fieldConflict,
  grantSchoolAccess,
  issueTemporaryPassword,
  rethrowUnique,
  type Tx,
} from './accounts.js';

const PREFIX_TAKEN = 'Ce préfixe est déjà utilisé par une autre école';
/** Les responsables d'une école : les comptes qui peuvent gérer les rôles. */
const MANAGER_ROLE = { deletedAt: null, permissions: { has: 'roles.manage' } };

/**
 * Console de la plateforme. Le gestionnaire administre les écoles (création, responsables,
 * suspension) mais ne voit jamais leurs données (élèves, notes, paiements).
 * Chaque action est inscrite au journal d'audit, marquée « plateforme ».
 */
@Injectable()
export class PlatformService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<PlatformSchool[]> {
    const schools = await this.prisma.school.findMany({
      where: { deletedAt: null },
      include: { _count: { select: { memberships: { where: { deletedAt: null } } } } },
      orderBy: { name: 'asc' },
    });
    return schools.map((s) => this.toSchool(s, s._count.memberships));
  }

  async detail(schoolId: string): Promise<PlatformSchoolDetail> {
    const school = await this.prisma.school.findFirst({
      where: { id: schoolId, deletedAt: null },
      include: { _count: { select: { memberships: { where: { deletedAt: null } } } } },
    });
    if (!school) throw new NotFoundException({ message: 'École introuvable' });
    const managers = await this.prisma.membership.findMany({
      where: { schoolId, deletedAt: null, role: MANAGER_ROLE },
      include: { user: true, role: true },
      orderBy: { createdAt: 'asc' },
    });
    return {
      ...this.toSchool(school, school._count.memberships),
      matriculeLocked: school.matriculeCounter > 0,
      managers: managers.map((m) => ({
        membershipId: m.id,
        fullName: m.user.fullName,
        email: m.user.email,
        phone: m.user.phone,
        roleName: m.role.name,
        isActive: m.isActive && m.user.isActive,
        mustChangePassword: m.user.mustChangePassword,
        lastLoginAt: m.user.lastLoginAt?.toISOString() ?? null,
      })),
    };
  }

  async create(actor: SessionUser, body: PlatformSchoolCreateInput): Promise<CreatedAccount> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (await tx.school.findUnique({ where: { matriculePrefix: body.matriculePrefix } })) {
          throw fieldConflict('matriculePrefix', PREFIX_TAKEN);
        }
        const schoolId = uuidv7();
        await tx.school.create({
          data: {
            id: schoolId,
            name: body.schoolName,
            matriculePrefix: body.matriculePrefix,
            gradeFormula: DEFAULT_GRADE_FORMULA,
            mentionThresholds: DEFAULT_MENTION_THRESHOLDS.map((t) => ({ ...t })),
          },
        });
        const roles = await createDefaultRoles(tx, schoolId);
        const roleId = roles.get(body.adminRoleKey);
        if (!roleId) throw new Error(`Rôle par défaut manquant : ${body.adminRoleKey}`);
        const { userId, ...account } = await grantSchoolAccess(tx, {
          schoolId,
          roleId,
          fullName: body.adminFullName,
          email: body.adminEmail,
          phone: body.adminPhone,
        });
        await this.log(tx, actor, schoolId, {
          action: 'school.create',
          entity: 'school',
          entityId: schoolId,
          entityLabel: body.schoolName,
          newValue: {
            matriculePrefix: body.matriculePrefix,
            firstManager: account.fullName,
            firstManagerId: userId,
          },
        });
        return account;
      });
    } catch (error) {
      return rethrowUnique(error, 'matriculePrefix', PREFIX_TAKEN);
    }
  }

  async update(
    actor: SessionUser,
    schoolId: string,
    body: PlatformSchoolUpdateInput,
  ): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const school = await this.findSchool(tx, schoolId);
        if (body.matriculePrefix !== school.matriculePrefix) {
          if (school.matriculeCounter > 0) {
            throw fieldConflict(
              'matriculePrefix',
              'Des matricules ont déjà été attribués : le préfixe ne peut plus changer',
            );
          }
          if (await tx.school.findUnique({ where: { matriculePrefix: body.matriculePrefix } })) {
            throw fieldConflict('matriculePrefix', PREFIX_TAKEN);
          }
        }
        await tx.school.update({
          where: { id: schoolId },
          data: {
            name: body.name,
            matriculePrefix: body.matriculePrefix,
            version: { increment: 1 },
          },
        });
        await this.log(tx, actor, schoolId, {
          action: 'school.update',
          entity: 'school',
          entityId: schoolId,
          entityLabel: body.name,
          oldValue: { name: school.name, matriculePrefix: school.matriculePrefix },
          newValue: body,
        });
      });
    } catch (error) {
      rethrowUnique(error, 'matriculePrefix', PREFIX_TAKEN);
    }
  }

  async suspend(actor: SessionUser, schoolId: string, body: PlatformSuspendInput): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const school = await this.findSchool(tx, schoolId);
      if (school.suspendedAt)
        throw new ConflictException({ message: 'Cette école est déjà suspendue' });
      await tx.school.update({
        where: { id: schoolId },
        data: { suspendedAt: new Date(), suspendedReason: body.reason, version: { increment: 1 } },
      });
      await this.log(tx, actor, schoolId, {
        action: 'school.suspend',
        entity: 'school',
        entityId: schoolId,
        entityLabel: school.name,
        newValue: { reason: body.reason },
      });
    });
  }

  async reactivate(actor: SessionUser, schoolId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const school = await this.findSchool(tx, schoolId);
      if (!school.suspendedAt)
        throw new ConflictException({ message: "Cette école n'est pas suspendue" });
      await tx.school.update({
        where: { id: schoolId },
        data: { suspendedAt: null, suspendedReason: null, version: { increment: 1 } },
      });
      await this.log(tx, actor, schoolId, {
        action: 'school.reactivate',
        entity: 'school',
        entityId: schoolId,
        entityLabel: school.name,
        oldValue: { suspendedAt: school.suspendedAt.toISOString(), reason: school.suspendedReason },
      });
    });
  }

  /** Ajoute un responsable (nouveau directeur, repreneur…). Compte existant : simple rattachement. */
  async addManager(
    actor: SessionUser,
    schoolId: string,
    body: PlatformAdminAddInput,
  ): Promise<CreatedAccount> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const school = await this.findSchool(tx, schoolId);
        const role = await tx.schoolRole.findFirst({
          where: { schoolId, key: body.roleKey, deletedAt: null },
        });
        if (!role)
          throw new BadRequestException({
            message: 'Ce rôle par défaut a été supprimé par l’école',
          });
        const { userId, ...account } = await grantSchoolAccess(tx, {
          schoolId,
          roleId: role.id,
          fullName: body.fullName,
          email: body.email,
          phone: body.phone,
        });
        await this.log(tx, actor, schoolId, {
          action: 'school.manager_add',
          entity: 'user',
          entityId: userId,
          entityLabel: account.fullName,
          newValue: {
            role: role.name,
            school: school.name,
            existingAccount: account.temporaryPassword === null,
          },
        });
        return account;
      });
    } catch (error) {
      return rethrowUnique(
        error,
        'email',
        'Ce contact vient d’être utilisé par un autre compte. Réessayez.',
      );
    }
  }

  /** Active / désactive un responsable (ex. directeur parti). Il doit rester au moins un responsable actif. */
  async setManagerActive(
    actor: SessionUser,
    membershipId: string,
    body: MembershipActiveInput,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const membership = await this.findManager(tx, membershipId);
      await tx.membership.update({
        where: { id: membershipId },
        data: { isActive: body.isActive, version: { increment: 1 } },
      });
      await assertSchoolKeepsManager(tx, membership.schoolId);
      await this.log(tx, actor, membership.schoolId, {
        action: body.isActive ? 'membership.activate' : 'membership.deactivate',
        entity: 'membership',
        entityId: membershipId,
        entityLabel: membership.user.fullName,
        oldValue: { isActive: membership.isActive },
        newValue: { isActive: body.isActive, role: membership.role.name },
      });
    });
  }

  /** Mot de passe oublié d'un responsable : nouveau mot de passe provisoire. */
  async resetManagerPassword(actor: SessionUser, membershipId: string): Promise<CreatedAccount> {
    return this.prisma.$transaction(async (tx) => {
      const membership = await this.findManager(tx, membershipId);
      if (membership.user.isPlatformAdmin) {
        throw new ForbiddenException({
          message: 'Le mot de passe d’un gestionnaire de la plateforme ne se réinitialise pas ici',
        });
      }
      const account = await issueTemporaryPassword(tx, membership.userId);
      await this.log(tx, actor, membership.schoolId, {
        action: 'user.reset_password',
        entity: 'user',
        entityId: membership.userId,
        entityLabel: membership.user.fullName,
      });
      return account;
    });
  }

  private toSchool(
    s: {
      id: string;
      name: string;
      matriculePrefix: string;
      createdAt: Date;
      suspendedAt: Date | null;
      suspendedReason: string | null;
    },
    memberCount: number,
  ): PlatformSchool {
    return {
      id: s.id,
      name: s.name,
      matriculePrefix: s.matriculePrefix,
      createdAt: s.createdAt.toISOString(),
      memberCount,
      suspendedAt: s.suspendedAt?.toISOString() ?? null,
      suspendedReason: s.suspendedReason,
    };
  }

  private async findSchool(tx: Tx, schoolId: string) {
    const school = await tx.school.findFirst({ where: { id: schoolId, deletedAt: null } });
    if (!school) throw new NotFoundException({ message: 'École introuvable' });
    return school;
  }

  /** La plateforme n'agit que sur les responsables d'école, pas sur le reste du personnel. */
  private async findManager(tx: Tx, membershipId: string) {
    const membership = await tx.membership.findFirst({
      where: { id: membershipId, deletedAt: null, role: MANAGER_ROLE, school: { deletedAt: null } },
      include: { user: true, role: true },
    });
    if (!membership) throw new NotFoundException({ message: 'Responsable introuvable' });
    return membership;
  }

  private log(
    tx: Tx,
    actor: SessionUser,
    schoolId: string,
    entry: Omit<Parameters<typeof audit>[1], 'schoolId' | 'userId' | 'byPlatform'>,
  ): Promise<void> {
    return audit(tx, { ...entry, schoolId, userId: actor.id, byPlatform: true });
  }
}
