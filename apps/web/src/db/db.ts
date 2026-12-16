import Dexie, { type EntityTable } from 'dexie';
import type { SyncEntity } from '@ecole/shared';
import { readCachedUser } from '@/auth/auth-storage';

/** Modification locale en attente d'envoi au serveur (CLAUDE.md §4). */
export interface OutboxEntry {
  id: string; // UUID v7 : identifiant de la modification, gardé si on la renvoie
  /** École de la session qui a fait la saisie : jamais envoyée dans une autre école. */
  schoolId: string;
  entity: SyncEntity;
  entityId: string;
  operation: 'create' | 'update';
  /** Version connue de la fiche (0 = création). */
  baseVersion: number;
  payload: unknown;
  createdAt: string; // ISO 8601
  attempts: number;
  /** Refusée par le serveur : à corriger, elle n'est plus renvoyée telle quelle. */
  error?: string;
  errors?: Record<string, string>;
}

/** Métadonnées et copies locales des données (lecture hors ligne). */
export interface SyncMeta {
  key: string;
  value: string;
}

export const db = new Dexie('ecole') as Dexie & {
  outbox: EntityTable<OutboxEntry, 'id'>;
  syncMeta: EntityTable<SyncMeta, 'key'>;
};

db.version(1).stores({
  outbox: 'id, entity, createdAt',
  syncMeta: 'key',
});

/** École active (copie locale de la session) : les données gardées sont propres à chaque école. */
export const activeSchoolId = (): string | null => readCachedUser()?.school?.id ?? null;

/** Copie locale d'une réponse de l'API (JSON). */
export async function readCache<T>(key: string, parse: (data: unknown) => T): Promise<T | null> {
  const row = await db.syncMeta.get(`${activeSchoolId()}:${key}`);
  if (!row) return null;
  try {
    return parse(JSON.parse(row.value));
  } catch {
    return null; // format ancien : ignoré
  }
}

export const writeCache = (key: string, value: unknown) =>
  db.syncMeta.put({ key: `${activeSchoolId()}:${key}`, value: JSON.stringify(value) });
