import {
  type EvaluationForm,
  type GradeForm,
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

/** Photo d'un élève (data URL JPEG) ou null pour la retirer ; remplace celle pas encore envoyée. */
export async function savePhotoLocally(studentId: string, dataUrl: string | null): Promise<void> {
  const schoolId = activeSchoolId();
  if (!schoolId) throw new Error('Aucune école active');
  await db.transaction('rw', db.outbox, async () => {
    const previous = (await db.outbox.where('entity').equals('studentPhoto').toArray()).find(
      (e) => e.entityId === studentId,
    );
    if (previous) await db.outbox.delete(previous.id);
    await db.outbox.add({
      id: uuidv7(),
      schoolId,
      entity: 'studentPhoto',
      entityId: studentId,
      operation: 'update',
      baseVersion: 0,
      payload: { dataUrl },
      createdAt: new Date().toISOString(),
      attempts: 0,
    });
  });
  void flushOutbox();
}

/** Abandonne une modification refusée par le serveur (rien n'est envoyé). */
export const discardOutboxEntry = (id: string) => db.outbox.delete(id);

/** Nouvelle évaluation (colonne de la grille), créée même hors ligne. */
export async function saveEvaluationLocally(form: EvaluationForm): Promise<void> {
  const schoolId = activeSchoolId();
  if (!schoolId) throw new Error('Aucune école active');
  await db.outbox.add({
    id: uuidv7(),
    schoolId,
    entity: 'evaluation',
    entityId: form.id,
    operation: 'create',
    baseVersion: 0,
    payload: form,
    createdAt: new Date().toISOString(),
    attempts: 0,
  });
  void flushOutbox();
}

/** Note d'un élève : remplace la note pas encore envoyée de la même case. */
export async function saveGradeLocally(form: GradeForm, version: number): Promise<void> {
  const schoolId = activeSchoolId();
  if (!schoolId) throw new Error('Aucune école active');
  await db.transaction('rw', db.outbox, async () => {
    const previous = (await db.outbox.where('entity').equals('grade').toArray()).find((e) => {
      const p = e.payload as GradeForm;
      return p.evaluationId === form.evaluationId && p.studentId === form.studentId;
    });
    if (previous) await db.outbox.delete(previous.id);
    await db.outbox.add({
      id: uuidv7(),
      schoolId,
      entity: 'grade',
      entityId: previous?.entityId ?? uuidv7(),
      operation: 'update',
      baseVersion: previous?.baseVersion ?? version,
      payload: form,
      createdAt: new Date().toISOString(),
      attempts: 0,
    });
  });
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
  const all = (await db.outbox.orderBy('createdAt').toArray()).filter(
    (e) => e.schoolId === schoolId,
  );
  // Une fiche à corriger retient ce qui la suit (photo d'un élève pas encore créé…).
  const blocked = new Set(all.filter((e) => e.error).map((e) => e.entityId));
  const entries = all.filter(
    (e) =>
      !e.error &&
      !(e.entity !== 'student' && blocked.has(e.entityId)) &&
      // Note d'une évaluation refusée : attend aussi.
      !(e.entity === 'grade' && blocked.has((e.payload as GradeForm).evaluationId)),
  );
  if (entries.length === 0 || !navigator.onLine) return report;
  let changed = false;
  // Envois de 50 modifications et d'environ 1 Mo au plus (photos).
  const batches: OutboxEntry[][] = [];
  let size = 0;
  for (const entry of entries) {
    const bytes = JSON.stringify(entry.payload).length;
    const last = batches.at(-1);
    if (!last || last.length >= 50 || size + bytes > 1_000_000) {
      batches.push([entry]);
      size = bytes;
    } else {
      last.push(entry);
      size += bytes;
    }
  }
  for (const batch of batches) {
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
    void queryClient.invalidateQueries({ queryKey: ['grades'] });
    await queryClient.invalidateQueries({ queryKey: STUDENTS_KEY });
  }
  return report;
}
