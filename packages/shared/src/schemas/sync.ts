import { z } from 'zod';
import { idSchema, isoDateTimeSchema } from './common';

/** Entités synchronisables entre le téléphone et le serveur. */
export const SYNC_ENTITIES = [
  'student',
  'enrollment',
  'studentPhoto',
  'evaluation',
  'grade',
] as const;
export const syncEntitySchema = z.enum(SYNC_ENTITIES);
export type SyncEntity = z.infer<typeof syncEntitySchema>;

/** Une modification de la file `outbox`, envoyée au serveur au retour du réseau. */
export const outboxChangeSchema = z.object({
  id: idSchema,
  entity: syncEntitySchema,
  entityId: idSchema,
  operation: z.enum(['create', 'update']),
  baseVersion: z.number().int().nonnegative(), // version connue du client (0 = création)
  payload: z.unknown(),
  createdAt: isoDateTimeSchema,
});
export type OutboxChange = z.infer<typeof outboxChangeSchema>;

export const pushRequestSchema = z.object({ changes: z.array(outboxChangeSchema).min(1).max(100) });
export type PushRequest = z.infer<typeof pushRequestSchema>;

/**
 * applied : enregistrée · duplicate : déjà reçue (renvoi après coupure) ·
 * conflict : modifiée entre-temps sur le serveur, sa version est gardée ·
 * rejected : refusée (à corriger sur le téléphone).
 */
export const pushResultSchema = z.object({
  changeId: idSchema,
  status: z.enum(['applied', 'duplicate', 'conflict', 'rejected']),
  message: z.string().optional(),
  errors: z.record(z.string(), z.string()).optional(),
});
export type PushResult = z.infer<typeof pushResultSchema>;
export const pushResponseSchema = z.object({ results: z.array(pushResultSchema) });
