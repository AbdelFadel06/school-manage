import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { parseLoginIdentifier, type ChangePasswordInput, type LoginInput } from '@ecole/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { audit } from '../audit/audit.js';
import { currentRequestContext } from '../audit/request-context.js';
import {
  identifierKey,
  lockoutMessage,
  lockoutRemainingMs,
  LOGIN_WINDOW_MS,
  MAX_FAILURES_PER_IDENTIFIER,
  maxFailuresPerIp,
} from './login-throttle.js';
import { hashPassword, verifyPassword } from './password.js';
import type { SessionPayload, SessionUser } from './auth.types.js';

const INVALID_CREDENTIALS = 'Identifiant ou mot de passe incorrect';

@Injectable()
export class AuthService {
  /** Hash factice : évite de révéler par le temps de réponse qu'un compte n'existe pas. */
  private dummyHash: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  /**
   * Charge la personne et son école active. Renvoie null si le compte est désactivé.
   * Écoles suspendues ou rattachements désactivés : ignorés.
   * Si l'école demandée n'est plus accessible, `school` vaut null (la personne en choisira une autre).
   */
  async loadSessionUser(userId: string, schoolId: string | null): Promise<SessionUser | null> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, isActive: true, deletedAt: null },
      include: {
        memberships: {
          where: {
            isActive: true,
            deletedAt: null,
            school: { deletedAt: null, suspendedAt: null },
            role: { deletedAt: null },
          },
          include: { school: { select: { id: true, name: true } }, role: true },
          orderBy: { school: { name: 'asc' } },
        },
      },
    });
    if (!user) return null;

    const active = schoolId ? user.memberships.find((m) => m.schoolId === schoolId) : undefined;
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      mustChangePassword: user.mustChangePassword,
      isPlatformAdmin: user.isPlatformAdmin,
      school: active ? { id: active.school.id, name: active.school.name } : null,
      role: active ? { id: active.role.id, name: active.role.name, key: active.role.key } : null,
      permissions: active ? active.role.permissions : [],
      memberships: user.memberships.map((m) => ({
        schoolId: m.schoolId,
        schoolName: m.school.name,
        roleName: m.role.name,
      })),
      membershipId: active?.id ?? null,
    };
  }

  /** Connexion du personnel : e-mail ou téléphone + mot de passe. Succès et échecs sont journalisés. */
  async login(input: LoginInput): Promise<{ user: SessionUser; token: string }> {
    const identifier = parseLoginIdentifier(input.identifier);
    const record = identifier
      ? await this.prisma.user.findFirst({
          where: { ...identifier, isActive: true, deletedAt: null },
        })
      : null;
    const key = identifierKey(identifier, input.identifier);

    // Trop d'échecs récents : refus sans même vérifier le mot de passe.
    await this.assertNotThrottled(key, record?.id ?? null);

    this.dummyHash ??= hashPassword('mot-de-passe-factice');
    const valid = await verifyPassword(
      input.password,
      record?.passwordHash ?? (await this.dummyHash),
    );
    if (!record || !record.passwordHash || !valid) {
      // Trace des échecs (tentatives répétées = attaque possible). Jamais le mot de passe saisi.
      await audit(this.prisma, {
        schoolId: null,
        userId: record?.id ?? null,
        action: 'auth.login_failed',
        entity: 'user',
        entityId: record?.id ?? null,
        entityLabel: key,
      });
      throw new UnauthorizedException({ message: INVALID_CREDENTIALS });
    }

    // Une seule école : elle est choisie d'office. Plusieurs : la personne choisit ensuite.
    let user = await this.loadSessionUser(record.id, null);
    if (!user) throw new UnauthorizedException({ message: INVALID_CREDENTIALS });
    if (user.memberships.length === 0 && !user.isPlatformAdmin) {
      const suspended = await this.prisma.membership.count({
        where: {
          userId: record.id,
          isActive: true,
          deletedAt: null,
          school: { suspendedAt: { not: null } },
        },
      });
      await audit(this.prisma, {
        schoolId: null,
        userId: record.id,
        action: 'auth.login_blocked',
        entity: 'user',
        entityId: record.id,
        entityLabel: record.fullName,
        newValue: { reason: suspended > 0 ? 'school_suspended' : 'no_school' },
      });
      throw new ForbiddenException({
        message:
          suspended > 0
            ? "L'accès de votre école est suspendu. Contactez le support de la plateforme."
            : "Ce compte n'a accès à aucune école. Contactez la direction.",
      });
    }
    const only = user.memberships.length === 1 ? user.memberships[0] : undefined;
    if (only) user = (await this.loadSessionUser(record.id, only.schoolId)) ?? user;

    await this.prisma.user.update({ where: { id: record.id }, data: { lastLoginAt: new Date() } });
    await audit(this.prisma, {
      schoolId: user.school?.id ?? null,
      userId: user.id,
      action: 'auth.login',
      entity: 'user',
      entityId: user.id,
      entityLabel: user.fullName,
    });
    return { user, token: await this.signSession(user.id, user.school?.id ?? null) };
  }

  /**
   * Limite les essais de mot de passe : par identifiant (une personne visée)
   * et par adresse IP (plusieurs identifiants essayés depuis le même appareil).
   * Un succès remet à zéro le compteur de l'identifiant.
   */
  private async assertNotThrottled(key: string, userId: string | null): Promise<void> {
    const now = new Date();
    let since = new Date(now.getTime() - LOGIN_WINDOW_MS);
    if (userId) {
      const lastSuccess = await this.prisma.auditLog.findFirst({
        where: { action: 'auth.login', entityId: userId, createdAt: { gt: since } },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
      if (lastSuccess) since = lastSuccess.createdAt;
    }
    const failedAt = async (where: { entityLabel: string } | { ipAddress: string }, take: number) =>
      (
        await this.prisma.auditLog.findMany({
          where: { action: 'auth.login_failed', createdAt: { gt: since }, ...where },
          orderBy: { createdAt: 'desc' },
          take,
          select: { createdAt: true },
        })
      ).map((f) => f.createdAt);

    let remaining = lockoutRemainingMs(
      await failedAt({ entityLabel: key }, MAX_FAILURES_PER_IDENTIFIER),
      MAX_FAILURES_PER_IDENTIFIER,
      now,
    );
    let scope: 'identifier' | 'ip' = 'identifier';
    const { ipAddress } = currentRequestContext();
    if (remaining === 0 && ipAddress) {
      // Fenêtre complète pour l'IP : un succès d'une personne ne débloque pas l'adresse.
      since = new Date(now.getTime() - LOGIN_WINDOW_MS);
      remaining = lockoutRemainingMs(
        await failedAt({ ipAddress }, maxFailuresPerIp()),
        maxFailuresPerIp(),
        now,
      );
      scope = 'ip';
    }
    if (remaining === 0) return;

    await audit(this.prisma, {
      schoolId: null,
      userId,
      action: 'auth.login_throttled',
      entity: 'user',
      entityId: userId,
      entityLabel: key,
      newValue: { scope, minutes: Math.ceil(remaining / 60_000) },
    });
    throw new HttpException({ message: lockoutMessage(remaining) }, HttpStatus.TOO_MANY_REQUESTS);
  }

  /** Change l'école active (personne rattachée à plusieurs écoles). */
  async selectSchool(
    userId: string,
    schoolId: string,
  ): Promise<{ user: SessionUser; token: string }> {
    const user = await this.loadSessionUser(userId, schoolId);
    if (!user?.school)
      throw new ForbiddenException({ message: "Vous n'avez pas accès à cette école" });
    await audit(this.prisma, {
      schoolId,
      userId,
      action: 'auth.select_school',
      entity: 'user',
      entityId: userId,
      entityLabel: user.fullName,
    });
    return { user, token: await this.signSession(userId, schoolId) };
  }

  async changePassword(user: SessionUser, input: ChangePasswordInput): Promise<void> {
    const record = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (
      !record.passwordHash ||
      !(await verifyPassword(input.currentPassword, record.passwordHash))
    ) {
      throw new BadRequestException({
        message: 'Données invalides',
        errors: { currentPassword: 'Mot de passe actuel incorrect' },
      });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: await hashPassword(input.newPassword),
          mustChangePassword: false,
          version: { increment: 1 },
        },
      });
      await audit(tx, {
        schoolId: user.school?.id ?? null,
        userId: user.id,
        action: record.mustChangePassword ? 'auth.password_set' : 'auth.password_change',
        entity: 'user',
        entityId: user.id,
        entityLabel: user.fullName,
      });
    });
  }

  signSession(userId: string, schoolId: string | null): Promise<string> {
    const payload: SessionPayload = { sub: userId, sid: schoolId };
    return this.jwt.signAsync(payload);
  }
}
