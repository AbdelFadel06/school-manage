import {
  pushResponseSchema,
  uuidv7,
  type ReenrollPayload,
  type StudentFormInput,
} from '@ecole/shared';
import { queryClient } from '@/app/query-client';
import { activeSchoolId, db, type OutboxEntry } from '@/db/db';
import { api, ApiError } from '@/lib/api-client';

export const STUDENTS_KEY = ['students'] as const;

/**
 * Inscription ou modification d'un élève : écrite d'abord sur le téléphone, puis envoyée.
 * Une fiche pas encore envoyée est remplacée (une seule modification en attente par élève).
 */
export async function saveStudentLocally(
  form: StudentFormInput,
  base: { operation: 'create' | 'update'; version: number },
): Promise<void> {
  const schoolId = activeSchoolId();
  if (!schoolId) throw new Error('Aucune école active');
  await db.transaction('rw', db.outbox, async () => {
    const waiting = await db.outbox.where('entity').equals('student').toArray();
    const previous = waiting.find((e) => e.entityId === form.id);
    if (previous) await db.outbox.delete(previous.id);
    await db.outbox.add({
      id: uuidv7(),
      schoolId,
      entity: 'student',
      entityId: form.id,
      // Jamais envoyée : reste une création.
      operation: previous?.operation === 'create' ? 'create' : base.operation,
      baseVersion: previous?.baseVersion ?? base.version,
      payload: form,
      createdAt: new Date().toISOString(),
      attempts: 0,
    });
  });
  void flushOutbox();
}

/** Import d'un fichier : une inscription par élève, dans l'ordre du fichier (matricules suivis). */
export async function saveImportedStudentsLocally(forms: StudentFormInput[]): Promise<void> {
  const schoolId = activeSchoolId();
  if (!schoolId) throw new Error('Aucune école active');
  const start = Date.now();
  await db.outbox.bulkAdd(
    forms.map((form, i) => ({
      id: uuidv7(),
      schoolId,
      entity: 'student' as const,
      entityId: form.id,
      operation: 'create' as const,
      baseVersion: 0,
      payload: form,
      createdAt: new Date(start + i).toISOString(),
      attempts: 0,
    })),
  );
  void flushOutbox();
}

/**
 * Réinscriptions (une ou toute une classe) : gardées sur le téléphone puis envoyées.
 * Une réinscription pas encore envoyée du même élève est remplacée.
 */
export async function saveReenrollmentsLocally(payloads: ReenrollPayload[]): Promise<void> {
  const schoolId = activeSchoolId();
  if (!schoolId) throw new Error('Aucune école active');
  const createdAt = new Date().toISOString();
  await db.transaction('rw', db.outbox, async () => {
    const waiting = await db.outbox.where('entity').equals('enrollment').toArray();
    for (const payload of payloads) {
      const previous = waiting.find(
        (e) => (e.payload as ReenrollPayload).studentId === payload.studentId,
      );
      if (previous) await db.outbox.delete(previous.id);
      await db.outbox.add({
        id: uuidv7(),
        schoolId,
        entity: 'enrollment',
        entityId: previous?.entityId ?? uuidv7(),
        operation: 'create',
        baseVersion: 0,
        payload,
        createdAt,
        attempts: 0,
      });
    }
  });
  void flushOutbox();
}

export interface FlushReport {
  conflicts: string[];
}

let running: Promise<FlushReport> | null = null;
let again = false;

/**
 * Envoie la file au serveur. Sans réseau, ou en cas d'erreur, elle attend le prochain essai.
 * Appelée pendant un envoi : un nouveau passage suit, pour la modification ajoutée entre-temps.
 */
export function flushOutbox(): Promise<FlushReport> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    const report: FlushReport = { conflicts: [] };
    do {
      again = false;
      report.conflicts.push(...(await send()).conflicts);
    } while (again);
    return report;
  })().finally(() => {
    running = null;
  });
  return running;
}

async function send(): Promise<FlushReport> {
  const report: FlushReport = { conflicts: [] };
  const schoolId = activeSchoolId();
  const entries = (await db.outbox.orderBy('createdAt').toArray()).filter(
    (e) => !e.error && e.schoolId === schoolId,
  );
  if (entries.length === 0 || !navigator.onLine) return report;
  let changed = false;
  for (let i = 0; i < entries.length; i += 50) {
    const batch = entries.slice(i, i + 50);
    let results;
    try {
      ({ results } = await api('/sync/push', {
        method: 'POST',
        body: {
          changes: batch.map(
            ({ id, entity, entityId, operation, baseVersion, payload, createdAt }) => ({
              id,
              entity,
              entityId,
              operation,
              baseVersion,
              payload,
              createdAt,
            }),
          ),
        },
        schema: pushResponseSchema,
      }));
    } catch (error) {
      // Réseau coupé, session expirée… : on réessaiera.
      await Promise.all(batch.map((e) => db.outbox.update(e.id, { attempts: e.attempts + 1 })));
      if (!(error instanceof ApiError)) throw error;
      break;
    }
    for (const r of results) {
      const entry: OutboxEntry | undefined = batch.find((e) => e.id === r.changeId);
      if (!entry) continue;
      if (r.status === 'rejected')
        await db.outbox.update(entry.id, { error: r.message ?? 'Refusée', errors: r.errors ?? {} });
      else {
        await db.outbox.delete(entry.id);
        changed = true;
        if (r.status === 'conflict' && r.message) report.conflicts.push(r.message);
      }
    }
  }
  if (changed) {
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    await queryClient.invalidateQueries({ queryKey: STUDENTS_KEY });
  }
  return report;
}
