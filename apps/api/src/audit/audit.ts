import { uuidv7 } from '@ecole/shared';
import { Prisma } from '../generated/prisma/client.js';
import { currentRequestContext } from './request-context.js';

/** Client Prisma ou transaction : l'entrée d'audit est écrite avec l'action, dans la même transaction. */
interface AuditWriter {
  auditLog: { create: (args: { data: Prisma.AuditLogUncheckedCreateInput }) => Promise<unknown> };
}

export interface AuditEntryInput {
  /** École concernée (null : action hors école, ex. connexion échouée). */
  schoolId: string | null;
  /** Auteur (null si inconnu). */
  userId: string | null;
  /** Action faite depuis la console de la plateforme. */
  byPlatform?: boolean;
  /** Clé stable « domaine.verbe » : role.create, user.reset_password, school.suspend… */
  action: string;
  entity: string;
  entityId?: string | null;
  /** Nom lisible de l'élément au moment de l'action (le nom peut changer ensuite). */
  entityLabel?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
}

const json = (v: unknown) => (v === undefined ? Prisma.DbNull : (v as Prisma.InputJsonValue));

/**
 * Journal d'audit : qui, quand, d'où (IP, appareil), quoi, avant / après.
 * Les lignes ne sont jamais modifiées ni supprimées (trigger PostgreSQL).
 * Ne jamais y mettre de mot de passe ni de code secret.
 */
export async function audit(db: AuditWriter, entry: AuditEntryInput): Promise<void> {
  const { ipAddress, userAgent } = currentRequestContext();
  await db.auditLog.create({
    data: {
      id: uuidv7(),
      schoolId: entry.schoolId,
      userId: entry.userId,
      byPlatform: entry.byPlatform ?? false,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      entityLabel: entry.entityLabel ?? null,
      oldValue: json(entry.oldValue),
      newValue: json(entry.newValue),
      ipAddress,
      userAgent,
    },
  });
}
