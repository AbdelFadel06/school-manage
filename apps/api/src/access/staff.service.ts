import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  canDelegateRole,
  type CreatedAccount,
  type StaffCreateInput,
  type StaffMember,
  type StaffUpdateInput,
} from '@ecole/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SessionUser } from '../auth/auth.types.js';
import { audit } from '../audit/audit.js';
import {
  assertSchoolKeepsManager,
  grantSchoolAccess,
  issueTemporaryPassword,
  rethrowUnique,
  type Tx,
} from './accounts.js';
import { actorRole, schoolOf } from './roles.service.js';

const NOT_ALLOWED =
  "Vous ne pouvez pas gérer ce compte : son rôle a des droits que vous n'avez pas";

/** Comptes du personnel de l'école active. */
@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: SessionUser): Promise<StaffMember[]> {
    const schoolId = schoolOf(user);
    const memberships = await this.prisma.membership.findMany({
      where: { schoolId, deletedAt: null, user: { deletedAt: null } },
      include: {
        role: true,
        user: {
          include: {
            _count: {
              select: { memberships: { where: { schoolId: { not: schoolId }, deletedAt: null } } },
            },
          },
        },
      },
      orderBy: { user: { fullName: 'asc' } },
    });
    const actor = actorRole(user);
    return memberships.map((m) => ({
      id: m.id,
      userId: m.userId,
      fullName: m.user.fullName,
      email: m.user.email,
      phone: m.user.phone,
      role: { id: m.role.id, name: m.role.name, key: m.role.key },
      isActive: m.isActive,
      mustChangePassword: m.user.mustChangePassword,
      lastLoginAt: m.user.lastLoginAt?.toISOString() ?? null,
      manageable: m.id !== user.membershipId && canDelegateRole(actor, m.role),
      sharedAccount: m.user._count.memberships > 0 || m.user.isPlatformAdmin,
    }));
  }

  async create(user: SessionUser, input: StaffCreateInput): Promise<CreatedAccount> {
    const schoolId = schoolOf(user);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const role = await this.assignableRole(tx, user, schoolId, input.roleId);
        const { userId, ...account } = await grantSchoolAccess(tx, { schoolId, ...input });
        await audit(tx, {
          schoolId,
          userId: user.id,
          action: 'user.grant_access',
          entity: 'user',
          entityId: userId,
          entityLabel: account.fullName,
          newValue: { role: role.name, existingAccount: account.temporaryPassword === null },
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

  async update(user: SessionUser, membershipId: string, input: StaffUpdateInput): Promise<void> {
    const schoolId = schoolOf(user);
    await this.prisma.$transaction(async (tx) => {
      const membership = await this.manageableMembership(tx, user, schoolId, membershipId);
      const role = await this.assignableRole(tx, user, schoolId, input.roleId);
      await tx.membership.update({
        where: { id: membershipId },
        data: { roleId: input.roleId, isActive: input.isActive, version: { increment: 1 } },
      });
      await assertSchoolKeepsManager(tx, schoolId);
      await audit(tx, {
        schoolId,
        userId: user.id,
        action: 'membership.update',
        entity: 'membership',
        entityId: membershipId,
        entityLabel: membership.user.fullName,
        oldValue: { role: membership.role.name, isActive: membership.isActive },
        newValue: { role: role.name, isActive: input.isActive },
      });
    });
  }

  /** Nouveau mot de passe provisoire (personne qui a oublié le sien). */
  async resetPassword(user: SessionUser, membershipId: string): Promise<CreatedAccount> {
    const schoolId = schoolOf(user);
    return this.prisma.$transaction(async (tx) => {
      const membership = await this.manageableMembership(tx, user, schoolId, membershipId);
      const others = await tx.membership.count({
        where: { userId: membership.userId, schoolId: { not: schoolId }, deletedAt: null },
      });
      // Un compte partagé avec une autre école ne se réinitialise pas ici : l'école pourrait
      // sinon prendre la main sur un compte qui donne accès aux données d'une autre école.
      if (others > 0 || membership.user.isPlatformAdmin) {
        throw new ConflictException({
          message:
            'Cette personne utilise aussi son compte dans une autre école : elle doit contacter le support.',
        });
      }
      const account = await issueTemporaryPassword(tx, membership.userId);
      await audit(tx, {
        schoolId,
        userId: user.id,
        action: 'user.reset_password',
        entity: 'user',
        entityId: membership.userId,
        entityLabel: membership.user.fullName,
      });
      return account;
    });
  }

  private async assignableRole(tx: Tx, user: SessionUser, schoolId: string, roleId: string) {
    const role = await tx.schoolRole.findFirst({
      where: { id: roleId, schoolId, deletedAt: null },
    });
    if (!role)
      throw new NotFoundException({
        message: 'Rôle introuvable',
        errors: { roleId: 'Rôle introuvable' },
      });
    if (!canDelegateRole(actorRole(user), role)) {
      throw new ForbiddenException({
        message: "Vous ne pouvez pas attribuer ce rôle : il a des droits que vous n'avez pas",
      });
    }
    return role;
  }

  private async manageableMembership(
    tx: Tx,
    user: SessionUser,
    schoolId: string,
    membershipId: string,
  ) {
    const membership = await tx.membership.findFirst({
      where: { id: membershipId, schoolId, deletedAt: null },
      include: { role: true, user: true },
    });
    if (!membership) throw new NotFoundException({ message: 'Compte introuvable' });
    if (membership.id === user.membershipId) {
      throw new ForbiddenException({ message: 'Vous ne pouvez pas modifier votre propre accès' });
    }
    if (!canDelegateRole(actorRole(user), membership.role))
      throw new ForbiddenException({ message: NOT_ALLOWED });
    return membership;
  }
}
