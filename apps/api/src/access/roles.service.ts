import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  canDelegateRole,
  canGrantPermissions,
  expandPermissions,
  FOUNDER_ROLE_KEY,
  PERMISSIONS,
  uuidv7,
  type RoleInput,
  type RoleLike,
  type SchoolRole,
} from '@ecole/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SessionUser } from '../auth/auth.types.js';
import { audit } from '../audit/audit.js';
import { assertSchoolKeepsManager, fieldConflict, type Tx } from './accounts.js';

const NO_ESCALATION = "Vous ne pouvez pas donner des droits que vous n'avez pas vous-même";

/** Rôle de la personne connectée, pour les règles de délégation. */
export const actorRole = (user: SessionUser): RoleLike => ({
  key: user.role?.key ?? null,
  permissions: user.permissions,
});

/** École active (garantie par @RequirePermissions). */
export function schoolOf(user: SessionUser): string {
  if (!user.school)
    throw new ForbiddenException({ message: 'Choisissez une école pour continuer' });
  return user.school.id;
}

/**
 * Qui agit sur les rôles de quelle école :
 * - un membre de l'école, limité par ses propres droits ;
 * - la plateforme (aide au paramétrage), avec les droits d'un Promoteur, tracée « plateforme ».
 */
export interface RolesContext {
  schoolId: string;
  userId: string;
  actor: RoleLike;
  byPlatform: boolean;
}

export const schoolContext = (user: SessionUser): RolesContext => ({
  schoolId: schoolOf(user),
  userId: user.id,
  actor: actorRole(user),
  byPlatform: false,
});

export const platformContext = (user: SessionUser, schoolId: string): RolesContext => ({
  schoolId,
  userId: user.id,
  actor: { key: FOUNDER_ROLE_KEY, permissions: PERMISSIONS },
  byPlatform: true,
});

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ctx: RolesContext): Promise<SchoolRole[]> {
    const roles = await this.prisma.schoolRole.findMany({
      where: { schoolId: ctx.schoolId, deletedAt: null, school: { deletedAt: null } },
      include: { _count: { select: { memberships: { where: { deletedAt: null } } } } },
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
    });
    return roles.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description,
      permissions: r.permissions,
      locked: r.locked,
      memberCount: r._count.memberships,
      editable: !r.locked && canDelegateRole(ctx.actor, r),
      assignable: canDelegateRole(ctx.actor, r),
    }));
  }

  async create(ctx: RolesContext, input: RoleInput): Promise<void> {
    const permissions = expandPermissions(input.permissions);
    if (!canGrantPermissions(ctx.actor, permissions))
      throw new ForbiddenException({ message: NO_ESCALATION });

    await this.prisma.$transaction(async (tx) => {
      await this.assertSchool(tx, ctx.schoolId);
      await this.assertNameFree(tx, ctx.schoolId, input.name, null);
      const id = uuidv7();
      await tx.schoolRole.create({
        data: {
          id,
          schoolId: ctx.schoolId,
          name: input.name,
          description: input.description,
          permissions,
        },
      });
      await this.log(tx, ctx, {
        action: 'role.create',
        entityId: id,
        entityLabel: input.name,
        newValue: { name: input.name, permissions },
      });
    });
  }

  async update(ctx: RolesContext, roleId: string, input: RoleInput): Promise<void> {
    const permissions = expandPermissions(input.permissions);
    await this.prisma.$transaction(async (tx) => {
      const role = await this.findRole(tx, ctx.schoolId, roleId);
      if (role.locked)
        throw new ForbiddenException({ message: 'Ce rôle ne peut pas être modifié' });
      if (!canDelegateRole(ctx.actor, role) || !canGrantPermissions(ctx.actor, permissions)) {
        throw new ForbiddenException({ message: NO_ESCALATION });
      }
      await this.assertNameFree(tx, ctx.schoolId, input.name, roleId);
      await tx.schoolRole.update({
        where: { id: roleId },
        data: {
          name: input.name,
          description: input.description,
          permissions,
          version: { increment: 1 },
        },
      });
      await assertSchoolKeepsManager(tx, ctx.schoolId);
      await this.log(tx, ctx, {
        action: 'role.update',
        entityId: roleId,
        entityLabel: input.name,
        oldValue: { name: role.name, permissions: role.permissions },
        newValue: { name: input.name, permissions },
      });
    });
  }

  async remove(ctx: RolesContext, roleId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const role = await this.findRole(tx, ctx.schoolId, roleId);
      if (role.locked)
        throw new ForbiddenException({ message: 'Ce rôle ne peut pas être supprimé' });
      if (!canDelegateRole(ctx.actor, role))
        throw new ForbiddenException({ message: NO_ESCALATION });
      const members = await tx.membership.count({ where: { roleId, deletedAt: null } });
      if (members > 0) {
        throw new ConflictException({
          message:
            members === 1
              ? 'Ce rôle est attribué à 1 personne : changez-lui de rôle avant de le supprimer'
              : `Ce rôle est attribué à ${members} personnes : changez-leur de rôle avant de le supprimer`,
        });
      }
      await tx.schoolRole.update({
        where: { id: roleId },
        data: { deletedAt: new Date(), version: { increment: 1 } },
      });
      await this.log(tx, ctx, {
        action: 'role.delete',
        entityId: roleId,
        entityLabel: role.name,
        oldValue: { name: role.name, permissions: role.permissions },
      });
    });
  }

  private log(
    tx: Tx,
    ctx: RolesContext,
    entry: {
      action: string;
      entityId: string;
      entityLabel: string;
      oldValue?: unknown;
      newValue?: unknown;
    },
  ): Promise<void> {
    return audit(tx, {
      ...entry,
      entity: 'role',
      schoolId: ctx.schoolId,
      userId: ctx.userId,
      byPlatform: ctx.byPlatform,
    });
  }

  private async assertSchool(tx: Tx, schoolId: string): Promise<void> {
    if (!(await tx.school.findFirst({ where: { id: schoolId, deletedAt: null } }))) {
      throw new NotFoundException({ message: 'École introuvable' });
    }
  }

  private async findRole(tx: Tx, schoolId: string, roleId: string) {
    const role = await tx.schoolRole.findFirst({
      where: { id: roleId, schoolId, deletedAt: null },
    });
    if (!role) throw new NotFoundException({ message: 'Rôle introuvable' });
    return role;
  }

  private async assertNameFree(
    tx: Tx,
    schoolId: string,
    name: string,
    exceptId: string | null,
  ): Promise<void> {
    const clash = await tx.schoolRole.findFirst({
      where: {
        schoolId,
        deletedAt: null,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (clash) throw fieldConflict('name', 'Un rôle porte déjà cet intitulé');
  }
}
