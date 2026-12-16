import { ConflictException, ForbiddenException } from '@nestjs/common';
import { DEFAULT_ROLES, uuidv7, type CreatedAccount } from '@ecole/shared';
import { Prisma } from '../generated/prisma/client.js';
import { generateTemporaryPassword, hashPassword } from '../auth/password.js';

export type Tx = Prisma.TransactionClient;

/** Erreur 409 rattachée à un champ du formulaire. */
export const fieldConflict = (field: string, message: string) =>
  new ConflictException({ message, errors: { [field]: message } });

/** Crée les rôles par défaut d'une nouvelle école. */
export async function createDefaultRoles(tx: Tx, schoolId: string): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const role of DEFAULT_ROLES) {
    const id = uuidv7();
    ids.set(role.key, id);
    await tx.schoolRole.create({
      data: {
        id,
        schoolId,
        key: role.key,
        name: role.name,
        description: role.description,
        permissions: [...role.permissions],
        locked: role.locked,
      },
    });
  }
  return ids;
}

interface AccountInput {
  schoolId: string;
  roleId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
}

/**
 * Donne accès à une école à une personne.
 * - Nouvelle personne : compte créé avec un mot de passe provisoire (à changer à la 1re connexion).
 * - Personne déjà connue (même e-mail ou téléphone, ex. enseignant vacataire) : on la rattache,
 *   elle garde ses identifiants habituels.
 */
export async function grantSchoolAccess(
  tx: Tx,
  input: AccountInput,
): Promise<CreatedAccount & { userId: string }> {
  const contacts = [
    ...(input.email ? [{ email: input.email }] : []),
    ...(input.phone ? [{ phone: input.phone }] : []),
  ];
  const existing = await tx.user.findMany({ where: { OR: contacts } });
  if (existing.length > 1) {
    throw fieldConflict(
      'phone',
      'Cet e-mail et ce téléphone appartiennent à deux comptes différents',
    );
  }
  const login = input.email ?? input.phone ?? '';
  const known = existing[0];

  if (known) {
    if (known.deletedAt || !known.isActive) {
      throw new ForbiddenException({
        message: 'Ce compte est désactivé sur la plateforme. Contactez le support.',
      });
    }
    const membership = await tx.membership.findUnique({
      where: { userId_schoolId: { userId: known.id, schoolId: input.schoolId } },
    });
    if (membership && !membership.deletedAt) {
      throw fieldConflict(
        input.email ? 'email' : 'phone',
        'Cette personne a déjà un compte dans votre école',
      );
    }
    // Compte sans mot de passe (ex. parent connecté par SMS) : lui en donner un provisoire
    // n'est sûr que s'il n'a d'accès nulle part ailleurs (sinon l'école pourrait s'en servir
    // pour lire les données d'une autre école).
    const needsPassword = !known.passwordHash;
    if (needsPassword) {
      const elsewhere = await tx.membership.count({
        where: { userId: known.id, schoolId: { not: input.schoolId } },
      });
      const guardians = await tx.guardian.count({ where: { userId: known.id } });
      if (known.isPlatformAdmin || elsewhere > 0 || guardians > 0) {
        throw fieldConflict(
          input.email ? 'email' : 'phone',
          'Ce contact est déjà utilisé par un autre compte. Contactez le support.',
        );
      }
    }
    if (membership) {
      await tx.membership.update({
        where: { id: membership.id },
        data: { roleId: input.roleId, isActive: true, deletedAt: null, version: { increment: 1 } },
      });
    } else {
      await tx.membership.create({
        data: { id: uuidv7(), userId: known.id, schoolId: input.schoolId, roleId: input.roleId },
      });
    }
    if (needsPassword) {
      const temporaryPassword = generateTemporaryPassword();
      await tx.user.update({
        where: { id: known.id },
        data: { passwordHash: await hashPassword(temporaryPassword), mustChangePassword: true },
      });
      return {
        userId: known.id,
        fullName: known.fullName,
        login: known.email ?? known.phone ?? login,
        temporaryPassword,
      };
    }
    return {
      userId: known.id,
      fullName: known.fullName,
      login: known.email ?? known.phone ?? login,
      temporaryPassword: null,
    };
  }

  const temporaryPassword = generateTemporaryPassword();
  const userId = uuidv7();
  await tx.user.create({
    data: {
      id: userId,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      passwordHash: await hashPassword(temporaryPassword),
      mustChangePassword: true,
    },
  });
  await tx.membership.create({
    data: { id: uuidv7(), userId, schoolId: input.schoolId, roleId: input.roleId },
  });
  return { userId, fullName: input.fullName, login, temporaryPassword };
}

/**
 * Règle de sûreté : il reste toujours au moins une personne active capable de gérer les rôles.
 * À appeler dans la transaction, après la modification : annule tout si elle est violée.
 */
export async function assertSchoolKeepsManager(tx: Tx, schoolId: string): Promise<void> {
  const managers = await tx.membership.count({
    where: {
      schoolId,
      isActive: true,
      deletedAt: null,
      user: { isActive: true, deletedAt: null },
      role: { deletedAt: null, permissions: { has: 'roles.manage' } },
    },
  });
  if (managers === 0) {
    throw new ConflictException({
      message:
        "Impossible : plus personne ne pourrait gérer les rôles de l'école. Gardez au moins un compte avec ce droit.",
    });
  }
}

/** Convertit une violation d'unicité Prisma (course entre deux requêtes) en 409 lisible. */
export function rethrowUnique(error: unknown, field: string, message: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw fieldConflict(field, message);
  }
  throw error;
}

/** Nouveau mot de passe provisoire : la personne devra le changer à sa prochaine connexion. */
export async function issueTemporaryPassword(tx: Tx, userId: string): Promise<CreatedAccount> {
  const temporaryPassword = generateTemporaryPassword();
  const user = await tx.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(temporaryPassword),
      mustChangePassword: true,
      version: { increment: 1 },
    },
  });
  return { fullName: user.fullName, login: user.email ?? user.phone ?? '', temporaryPassword };
}
