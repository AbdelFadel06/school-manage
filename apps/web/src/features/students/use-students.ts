import { useQuery } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  reenrollmentDataSchema,
  reenrollPayloadSchema,
  studentDetailSchema,
  studentFormSchema,
  studentListSchema,
  type StudentDetail,
  type StudentFormInput,
  type ReenrollPayload,
  type StudentList,
} from '@ecole/shared';
import { activeSchoolId, db, readCache, writeCache, type OutboxEntry } from '@/db/db';
import { api, ApiError } from '@/lib/api-client';
import { STUDENTS_KEY } from './outbox';

/** Réponse de l'API, gardée sur le téléphone ; hors ligne, la dernière copie est utilisée. */
async function cached<T>(key: string, path: string, parse: (data: unknown) => T): Promise<T> {
  try {
    const data = await api(path, { schema: parse });
    await writeCache(key, data);
    return data;
  } catch (error) {
    if (error instanceof ApiError && error.isOffline) {
      const copy = await readCache(key, parse);
      if (copy) return copy;
    }
    throw error;
  }
}

export const useStudentList = () =>
  useQuery({
    queryKey: [...STUDENTS_KEY, 'list'],
    queryFn: () => cached('students:list', '/students', (d) => studentListSchema.parse(d)),
  });

export const REENROLLMENT_KEY = [...STUDENTS_KEY, 'reenrollment'] as const;
export const fetchReenrollment = () =>
  cached('students:reenrollment', '/students/reenrollment', (d) => reenrollmentDataSchema.parse(d));
export const useReenrollment = () =>
  useQuery({ queryKey: REENROLLMENT_KEY, queryFn: fetchReenrollment });

export const useStudentDetail = (id: string, enabled = true) =>
  useQuery({
    queryKey: [...STUDENTS_KEY, id],
    enabled,
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
    queryFn: () => cached(`student:${id}`, `/students/${id}`, (d) => studentDetailSchema.parse(d)),
  });

/** Fiche en attente d'envoi, telle que saisie. */
export interface PendingStudent {
  entry: OutboxEntry;
  form: StudentFormInput;
}

/** Inscriptions et modifications pas encore reçues par le serveur. */
export function usePendingStudents(): PendingStudent[] {
  return (
    useLiveQuery(async () => {
      const schoolId = activeSchoolId();
      const entries = (await db.outbox.where('entity').equals('student').toArray()).filter(
        (e) => e.schoolId === schoolId,
      );
      return entries.flatMap((entry) => {
        // Saisie déjà validée par le formulaire ; on ne garde que ce qui se relit.
        const form = studentFormSchema.safeParse(entry.payload);
        return form.success ? [{ entry, form: entry.payload as StudentFormInput }] : [];
      });
    }, []) ?? []
  );
}

/** Réinscription en attente d'envoi. */
export interface PendingReenrollment {
  entry: OutboxEntry;
  payload: ReenrollPayload;
}

export function usePendingReenrollments(): PendingReenrollment[] {
  return (
    useLiveQuery(async () => {
      const schoolId = activeSchoolId();
      const entries = (await db.outbox.where('entity').equals('enrollment').toArray()).filter(
        (e) => e.schoolId === schoolId,
      );
      return entries.flatMap((entry) => {
        const payload = reenrollPayloadSchema.safeParse(entry.payload);
        return payload.success ? [{ entry, payload: payload.data }] : [];
      });
    }, []) ?? []
  );
}

/** Photo pas encore envoyée : data URL, null si retirée, undefined s'il n'y en a pas. */
export function usePendingPhoto(studentId: string): string | null | undefined {
  return useLiveQuery(async () => {
    const entry = (await db.outbox.where('entity').equals('studentPhoto').toArray()).find(
      (e) => e.entityId === studentId && e.schoolId === activeSchoolId(),
    );
    return entry ? ((entry.payload as { dataUrl: string | null }).dataUrl ?? null) : undefined;
  }, [studentId]);
}

/** Liste du serveur complétée par les fiches saisies sur ce téléphone. */
export function mergePending(
  list: StudentList,
  pending: PendingStudent[],
  reenrollments: PendingReenrollment[] = [],
) {
  const rows = new Map(
    list.students.map((s) => [s.id, { ...s, pending: null as OutboxEntry | null }]),
  );
  for (const { entry, payload } of reenrollments) {
    if (entry.error || rows.has(payload.studentId)) continue; // à corriger : pas encore inscrit
    rows.set(payload.studentId, {
      ...payload.student,
      classroomId: payload.classroomId,
      type: 'RETURNING',
      repeating: payload.repeating,
      photoUrl: null,
      pending: entry,
    });
  }
  for (const { entry, form } of pending) {
    const known = rows.get(form.id);
    rows.set(form.id, {
      id: form.id,
      matricule: known?.matricule ?? null,
      lastName: form.lastName.trim().toLocaleUpperCase('fr'),
      firstNames: form.firstNames.trim(),
      sex: form.sex,
      birthDate: form.birthDate,
      classroomId: form.classroomId,
      type: known?.type ?? 'NEW',
      repeating: form.repeating,
      photoUrl: known?.photoUrl ?? null,
      pending: entry,
    });
  }
  return [...rows.values()];
}

/** Fiche affichée à partir d'une saisie en attente (élève pas encore reçu par le serveur). */
export function detailFromForm(
  form: StudentFormInput,
  classroomName: string,
  known?: StudentDetail,
): StudentDetail {
  return {
    id: form.id,
    version: known?.version ?? 0,
    matricule: known?.matricule ?? null,
    lastName: form.lastName.trim().toLocaleUpperCase('fr'),
    firstNames: form.firstNames,
    sex: form.sex,
    birthDate: form.birthDate,
    birthPlace: form.birthPlace,
    nationality: form.nationality,
    npi: form.npi || null,
    previousSchool: form.previousSchool || null,
    medicalNotes: form.medicalNotes || null,
    photoUrl: known?.photoUrl ?? null,
    enrollment: {
      classroomId: form.classroomId,
      classroomName,
      type: known?.enrollment?.type ?? 'NEW',
      repeating: form.repeating,
      enrolledOn: known?.enrollment?.enrolledOn ?? '',
    },
    lastEnrollment: known?.lastEnrollment ?? null,
    guardians: form.guardians.map((g) => ({ ...g, phone: g.phone })),
    canSeeContacts: true,
  };
}
