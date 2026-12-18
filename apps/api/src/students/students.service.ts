import { Injectable, NotFoundException } from '@nestjs/common';
import {
  formatMatricule,
  hasPermission,
  PHOTO_MAX_BYTES,
  pushRequestSchema,
  reenrollFormSchema,
  studentPhotoSchema,
  studentFormSchema,
  todayIsoDate,
  uuidv7,
  type OutboxChange,
  type PushRequest,
  type PushResult,
  type ReenrollForm,
  type ReenrollmentData,
  type StudentPhoto,
  type StudentDetail,
  type StudentForm,
  type StudentList,
} from '@ecole/shared';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { audit } from '../audit/audit.js';
import { detectImage } from '../common/image.js';
import type { Tx } from '../access/accounts.js';
import type { SessionUser } from '../auth/auth.types.js';
import { schoolOf } from '../access/roles.service.js';
import { AcademicYearService } from '../school/academic-year.service.js';
import { GradesService } from '../grades/grades.service.js';

const alive = { deletedAt: null } as const;
const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
/** Les octets de la photo ne sont lus que par sa propre adresse. */
const noPhoto = { photo: true } as const;
/** Adresse versionnée : le navigateur garde la photo en cache tant qu'elle ne change pas. */
const photoUrl = (s: { id: string; photoUpdatedAt: Date | null }) =>
  s.photoUpdatedAt ? `/api/students/${s.id}/photo?v=${s.photoUpdatedAt.getTime()}` : null;

/** Refus d'une modification : message général et, si possible, le champ concerné. */
class Rejected extends Error {
  constructor(
    message: string,
    readonly errors: Record<string, string> = {},
  ) {
    super(message);
  }
}
const fieldError = (field: string, message: string) => new Rejected(message, { [field]: message });

/** Élèves de l'école active : liste de l'année, fiche, inscriptions reçues du téléphone. */
@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly years: AcademicYearService,
    private readonly grades: GradesService,
  ) {}

  async list(schoolId: string): Promise<StudentList> {
    const yearId = await this.years.currentId(schoolId);
    if (!yearId) return { yearLabel: null, classrooms: [], students: [], toReenroll: 0 };
    const [year, classrooms, enrollments, toReenroll] = await Promise.all([
      this.prisma.academicYear.findUniqueOrThrow({ where: { id: yearId } }),
      this.prisma.classroom.findMany({
        where: { academicYearId: yearId, ...alive },
        include: { level: true },
        orderBy: [{ level: { order: 'asc' } }, { name: 'asc' }],
      }),
      this.prisma.enrollment.findMany({
        where: { academicYearId: yearId, status: 'ACTIVE', ...alive, student: alive },
        include: { student: { omit: noPhoto } },
      }),
      this.countToReenroll(schoolId, yearId),
    ]);
    return {
      yearLabel: year.label,
      toReenroll,
      classrooms: classrooms.map(({ id, name, capacity }) => ({ id, name, capacity })),
      students: enrollments.map(({ student: s, ...e }) => ({
        id: s.id,
        matricule: s.matricule,
        lastName: s.lastName,
        firstNames: s.firstNames,
        sex: s.sex,
        birthDate: iso(s.birthDate),
        classroomId: e.classroomId,
        type: e.type,
        repeating: e.repeating,
        photoUrl: photoUrl(s),
      })),
    };
  }

  async detail(user: SessionUser, id: string): Promise<StudentDetail> {
    const schoolId = schoolOf(user);
    const contacts = hasPermission(user.permissions, 'students.contacts');
    const s = await this.prisma.student.findFirst({
      where: { id, schoolId, ...alive },
      omit: noPhoto,
      include: {
        enrollments: {
          where: { ...alive, academicYear: { isCurrent: true } },
          include: { classroom: true },
        },
        guardians: {
          where: alive,
          include: { guardian: true },
          orderBy: { isPrimary: 'desc' },
        },
      },
    });
    if (!s) throw new NotFoundException({ message: 'Élève introuvable' });
    const e = s.enrollments[0];
    const last = e
      ? null
      : await this.prisma.enrollment.findFirst({
          where: { studentId: s.id, ...alive },
          include: { classroom: true, academicYear: true },
          orderBy: { academicYear: { label: 'desc' } },
        });
    return {
      id: s.id,
      version: s.version,
      matricule: s.matricule,
      lastName: s.lastName,
      firstNames: s.firstNames,
      sex: s.sex,
      birthDate: iso(s.birthDate),
      birthPlace: s.birthPlace,
      nationality: s.nationality,
      npi: s.npi,
      previousSchool: s.previousSchool,
      medicalNotes: contacts ? s.medicalNotes : null,
      photoUrl: photoUrl(s),
      enrollment: e
        ? {
            classroomId: e.classroomId,
            classroomName: e.classroom.name,
            type: e.type,
            repeating: e.repeating,
            enrolledOn: iso(e.enrolledOn) ?? '',
          }
        : null,
      lastEnrollment: last
        ? { yearLabel: last.academicYear.label, classroomName: last.classroom.name }
        : null,
      guardians: contacts
        ? s.guardians.map(({ guardian: g, relationship }) => ({
            id: g.id,
            relationship,
            fullName: g.fullName,
            phone: g.phone,
          }))
        : [],
      canSeeContacts: contacts,
    };
  }

  /** Photo d'un élève de l'école active. */
  async photo(schoolId: string, id: string): Promise<{ bytes: Uint8Array; mime: string }> {
    const s = await this.prisma.student.findFirst({
      where: { id, schoolId, ...alive },
      select: { photo: true },
    });
    if (!s?.photo) throw new NotFoundException({ message: 'Aucune photo' });
    return { bytes: s.photo, mime: detectImage(Buffer.from(s.photo)) ?? 'image/jpeg' };
  }

  // ───────────── Réinscription ─────────────

  /** Année précédant l'année en cours (la plus récente avant elle). */
  private async previousYear(schoolId: string, yearId: string) {
    const current = await this.prisma.academicYear.findUniqueOrThrow({ where: { id: yearId } });
    const previous = await this.prisma.academicYear.findFirst({
      where: { schoolId, label: { lt: current.label }, ...alive },
      orderBy: { label: 'desc' },
    });
    return { current, previous };
  }

  /** Inscrits de l'an dernier sans inscription cette année. */
  private notReenrolled(previousId: string, yearId: string) {
    return {
      academicYearId: previousId,
      status: 'ACTIVE' as const,
      ...alive,
      student: { ...alive, enrollments: { none: { academicYearId: yearId, ...alive } } },
    };
  }

  private async countToReenroll(schoolId: string, yearId: string): Promise<number> {
    const { previous } = await this.previousYear(schoolId, yearId);
    if (!previous) return 0;
    return this.prisma.enrollment.count({ where: this.notReenrolled(previous.id, yearId) });
  }

  /** Classes de l'an dernier avec leurs élèves à réinscrire, et classes de l'année en cours. */
  async reenrollment(schoolId: string): Promise<ReenrollmentData> {
    const yearId = await this.years.currentId(schoolId);
    const empty = { previousYearLabel: null, levels: [], classrooms: [], sources: [] };
    if (!yearId) return { yearLabel: null, ...empty };
    const { current, previous } = await this.previousYear(schoolId, yearId);
    if (!previous) return { ...empty, yearLabel: current.label };
    const order = [{ level: { order: 'asc' as const } }, { name: 'asc' as const }];
    const [levels, classrooms, sources, left] = await Promise.all([
      this.prisma.level.findMany({ where: { schoolId, ...alive }, orderBy: { order: 'asc' } }),
      this.prisma.classroom.findMany({
        where: { academicYearId: yearId, ...alive },
        include: { _count: { select: { enrollments: { where: { status: 'ACTIVE', ...alive } } } } },
        orderBy: order,
      }),
      this.prisma.classroom.findMany({
        where: { academicYearId: previous.id, ...alive },
        orderBy: order,
      }),
      this.prisma.enrollment.findMany({
        where: this.notReenrolled(previous.id, yearId),
        include: { student: { omit: noPhoto } },
        orderBy: [{ student: { lastName: 'asc' } }, { student: { firstNames: 'asc' } }],
      }),
    ]);
    const ref = (c: { id: string; levelId: string; seriesId: string | null; name: string }) => ({
      id: c.id,
      levelId: c.levelId,
      seriesId: c.seriesId,
      name: c.name,
    });
    return {
      yearLabel: current.label,
      previousYearLabel: previous.label,
      levels: levels.map(({ id, name, order }) => ({ id, name, order })),
      classrooms: classrooms.map((c) => ({
        ...ref(c),
        capacity: c.capacity,
        count: c._count.enrollments,
      })),
      sources: sources
        .map((c) => ({
          ...ref(c),
          students: left
            .filter((e) => e.classroomId === c.id)
            .map(({ student: st }) => ({
              id: st.id,
              matricule: st.matricule,
              lastName: st.lastName,
              firstNames: st.firstNames,
              sex: st.sex,
              birthDate: iso(st.birthDate),
            })),
        }))
        .filter((c) => c.students.length > 0),
    };
  }

  // ───────────── Synchronisation ─────────────

  /** Modifications du téléphone, dans l'ordre ; chacune réussit ou échoue seule. */
  async push(user: SessionUser, body: PushRequest): Promise<PushResult[]> {
    const { changes } = pushRequestSchema.parse(body);
    const results: PushResult[] = [];
    for (const change of changes) results.push(await this.apply(user, change));
    return results;
  }

  private async apply(user: SessionUser, change: OutboxChange): Promise<PushResult> {
    if (change.entity === 'evaluation' || change.entity === 'grade')
      return this.grades.apply(user, change);
    const schoolId = schoolOf(user);
    const result = (status: PushResult['status'], extra: Partial<PushResult> = {}): PushResult => ({
      changeId: change.id,
      status,
      ...extra,
    });
    const needed =
      change.entity === 'student' ? ['students.edit', 'students.contacts'] : ['students.edit'];
    if (!needed.every((p) => user.permissions.includes(p)))
      return result('rejected', { message: 'Vous n’avez pas le droit d’inscrire des élèves' });
    const schema =
      change.entity === 'student'
        ? studentFormSchema
        : change.entity === 'enrollment'
          ? reenrollFormSchema
          : studentPhotoSchema;
    const parsed = schema.safeParse(change.payload);
    const id = parsed.success && ('id' in parsed.data ? parsed.data.id : change.entityId);
    if (!parsed.success || id !== change.entityId) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error?.issues ?? [])
        errors[issue.path.join('.') || '_'] ??= issue.message;
      return result('rejected', { message: 'Fiche incomplète', errors });
    }
    const data = parsed.data;

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT 1 FROM "School" WHERE id = ${schoolId}::uuid FOR UPDATE`;
          if (await tx.syncReceipt.findUnique({ where: { id: change.id } }))
            return result('duplicate');
          const actor = { schoolId, userId: user.id };
          const status =
            'dataUrl' in data
              ? await this.setPhoto(tx, actor, change.entityId, data)
              : 'studentId' in data
                ? await this.reenroll(tx, actor, change.entityId, data)
                : change.operation === 'create'
                  ? await this.create(tx, actor, data)
                  : await this.update(tx, actor, data, change.baseVersion);
          await tx.syncReceipt.create({
            data: {
              id: change.id,
              schoolId,
              entity: change.entity,
              entityId: change.entityId,
              status,
            },
          });
          return result(
            status,
            status === 'conflict'
              ? {
                  message:
                    'Fiche modifiée entre-temps par une autre personne : sa version est gardée',
                }
              : {},
          );
        },
        { timeout: 20_000 },
      );
    } catch (error) {
      if (error instanceof Rejected)
        return result('rejected', { message: error.message, errors: error.errors });
      throw error;
    }
  }

  private async create(
    tx: Tx,
    actor: { schoolId: string; userId: string },
    form: StudentForm,
  ): Promise<'applied' | 'conflict'> {
    if (await tx.student.findUnique({ where: { id: form.id } }))
      throw new Rejected('Cet élève est déjà enregistré');
    const classroom = await this.classroom(tx, actor.schoolId, form.classroomId);
    await this.checkNpi(tx, actor.schoolId, form.npi, form.id);
    const school = await tx.school.update({
      where: { id: actor.schoolId },
      data: { matriculeCounter: { increment: 1 } },
    });
    const matricule = formatMatricule(school.matriculePrefix, school.matriculeCounter);
    await tx.student.create({
      data: { id: form.id, schoolId: actor.schoolId, matricule, ...this.fields(form) },
    });
    await tx.enrollment.create({
      data: {
        id: form.id, // une seule inscription par élève à sa création : même identifiant
        studentId: form.id,
        academicYearId: classroom.academicYearId,
        classroomId: classroom.id,
        type: 'NEW',
        repeating: form.repeating,
        enrolledOn: new Date(todayIsoDate()),
      },
    });
    await this.saveGuardians(tx, actor.schoolId, form);
    await audit(tx, {
      ...actor,
      action: 'student.create',
      entity: 'student',
      entityId: form.id,
      entityLabel: `${form.lastName} ${form.firstNames} (${matricule})`,
      newValue: { classroom: classroom.name },
    });
    return 'applied';
  }

  private async update(
    tx: Tx,
    actor: { schoolId: string; userId: string },
    form: StudentForm,
    baseVersion: number,
  ): Promise<'applied' | 'conflict'> {
    const before = await tx.student.findFirst({
      where: { id: form.id, schoolId: actor.schoolId, ...alive },
      omit: noPhoto,
    });
    if (!before) throw new Rejected('Élève introuvable');
    if (before.version !== baseVersion) {
      // Version du serveur gardée ; le conflit est noté pour l'administration.
      await tx.syncConflict.create({
        data: {
          id: uuidv7(),
          schoolId: actor.schoolId,
          entity: 'student',
          entityId: form.id,
          clientValue: form as unknown as Prisma.InputJsonValue,
          serverValue: { version: before.version },
          userId: actor.userId,
        },
      });
      await audit(tx, {
        ...actor,
        action: 'sync.conflict',
        entity: 'student',
        entityId: form.id,
        entityLabel: `${before.lastName} ${before.firstNames}`,
      });
      return 'conflict';
    }
    await this.checkNpi(tx, actor.schoolId, form.npi, form.id);
    const enrollment = await tx.enrollment.findFirst({
      where: { studentId: form.id, ...alive, academicYear: { isCurrent: true } },
      include: { classroom: true },
    });
    if (!enrollment) throw new Rejected('Cet élève n’est pas inscrit cette année');
    let classroomName = enrollment.classroom.name;
    if (enrollment.classroomId !== form.classroomId) {
      classroomName = (await this.classroom(tx, actor.schoolId, form.classroomId)).name;
      const graded = await tx.grade.count({
        where: {
          studentId: form.id,
          ...alive,
          evaluation: { classroomId: enrollment.classroomId },
        },
      });
      if (graded > 0)
        throw fieldError(
          'classroomId',
          'L’élève a déjà des notes dans sa classe : changement impossible',
        );
    }
    await tx.student.update({
      where: { id: form.id },
      data: { ...this.fields(form), version: { increment: 1 } },
    });
    await tx.enrollment.update({
      where: { id: enrollment.id },
      data: { classroomId: form.classroomId, repeating: form.repeating, version: { increment: 1 } },
    });
    await this.saveGuardians(tx, actor.schoolId, form);
    const view = (
      s: {
        lastName: string;
        firstNames: string;
        birthPlace: string | null;
        npi: string | null;
        nationality: string;
      },
      birthDate: string | null,
      classroom: string,
    ) => ({
      name: `${s.lastName} ${s.firstNames}`,
      birthDate,
      birthPlace: s.birthPlace,
      nationality: s.nationality,
      npi: s.npi,
      classroom,
    });
    await audit(tx, {
      ...actor,
      action: 'student.update',
      entity: 'student',
      entityId: form.id,
      entityLabel: `${form.lastName} ${form.firstNames} (${before.matricule ?? '—'})`,
      oldValue: view(before, iso(before.birthDate), enrollment.classroom.name),
      newValue: view(form, form.birthDate, classroomName),
    });
    return 'applied';
  }

  /** Photo remplacée ou retirée. Ne change pas la version de la fiche (pas de faux conflit). */
  private async setPhoto(
    tx: Tx,
    actor: { schoolId: string; userId: string },
    studentId: string,
    { dataUrl }: StudentPhoto,
  ): Promise<'applied'> {
    const student = await tx.student.findFirst({
      where: { id: studentId, schoolId: actor.schoolId, ...alive },
      select: { lastName: true, firstNames: true, matricule: true },
    });
    if (!student) throw new Rejected('Élève introuvable');
    let photo: Buffer | null = null;
    if (dataUrl) {
      photo = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
      if (detectImage(photo) !== 'image/jpeg') throw new Rejected('Photo JPEG attendue');
      if (photo.length > PHOTO_MAX_BYTES) throw new Rejected('Photo trop lourde (60 Ko maximum)');
    }
    await tx.student.update({
      where: { id: studentId },
      data: { photo: photo && new Uint8Array(photo), photoUpdatedAt: photo ? new Date() : null },
    });
    await audit(tx, {
      ...actor,
      action: photo ? 'student.photo' : 'student.photo_delete',
      entity: 'student',
      entityId: studentId,
      entityLabel: `${student.lastName} ${student.firstNames} (${student.matricule ?? '—'})`,
    });
    return 'applied';
  }

  /** Réinscription dans une classe de l'année en cours ; l'identifiant vient du téléphone. */
  private async reenroll(
    tx: Tx,
    actor: { schoolId: string; userId: string },
    enrollmentId: string,
    form: ReenrollForm,
  ): Promise<'applied'> {
    const student = await tx.student.findFirst({
      where: { id: form.studentId, schoolId: actor.schoolId, ...alive },
    });
    if (!student) throw new Rejected('Élève introuvable');
    const classroom = await this.classroom(tx, actor.schoolId, form.classroomId);
    const already = await tx.enrollment.findFirst({
      where: { studentId: student.id, academicYearId: classroom.academicYearId, ...alive },
      include: { classroom: true },
    });
    if (already)
      throw new Rejected(
        `${student.lastName} ${student.firstNames} est déjà inscrit en ${already.classroom.name}`,
      );
    await tx.enrollment.create({
      data: {
        id: enrollmentId,
        studentId: student.id,
        academicYearId: classroom.academicYearId,
        classroomId: classroom.id,
        type: 'RETURNING',
        repeating: form.repeating,
        enrolledOn: new Date(todayIsoDate()),
      },
    });
    await audit(tx, {
      ...actor,
      action: 'student.reenroll',
      entity: 'student',
      entityId: student.id,
      entityLabel: `${student.lastName} ${student.firstNames} (${student.matricule ?? '—'})`,
      newValue: { classroom: classroom.name, repeating: form.repeating },
    });
    return 'applied';
  }

  private fields(form: StudentForm) {
    return {
      lastName: form.lastName,
      firstNames: form.firstNames,
      sex: form.sex,
      birthDate: new Date(form.birthDate),
      birthPlace: form.birthPlace,
      nationality: form.nationality,
      npi: form.npi,
      previousSchool: form.previousSchool,
      medicalNotes: form.medicalNotes,
    };
  }

  /** Classe de l'année en cours de l'école. */
  private async classroom(tx: Tx, schoolId: string, id: string) {
    const classroom = await tx.classroom.findFirst({
      where: { id, ...alive, academicYear: { schoolId, isCurrent: true, ...alive } },
    });
    if (!classroom) throw fieldError('classroomId', 'Classe introuvable : choisissez-en une autre');
    return classroom;
  }

  private async checkNpi(tx: Tx, schoolId: string, npi: string | null, studentId: string) {
    if (!npi) return;
    const other = await tx.student.findFirst({
      where: { schoolId, npi, id: { not: studentId } },
    });
    if (other)
      throw fieldError('npi', `Ce NPI est déjà celui de ${other.lastName} ${other.firstNames}`);
  }

  /**
   * Parents de l'élève. Un même numéro = une même personne : les frères et sœurs
   * partagent la fiche du parent (et plus tard son compte parent).
   */
  private async saveGuardians(tx: Tx, schoolId: string, form: StudentForm): Promise<void> {
    const kept: string[] = [];
    for (const [i, g] of form.guardians.entries()) {
      const existing = await tx.guardian.findFirst({
        where: { schoolId, phone: g.phone, ...alive },
      });
      const guardianId = existing?.id ?? g.id;
      if (existing)
        await tx.guardian.update({
          where: { id: existing.id },
          data: { fullName: g.fullName, version: { increment: 1 } },
        });
      else
        await tx.guardian.upsert({
          where: { id: g.id },
          create: {
            id: g.id,
            schoolId,
            fullName: g.fullName,
            phone: g.phone,
            relationship: g.relationship,
          },
          update: { fullName: g.fullName, phone: g.phone, version: { increment: 1 } },
        });
      kept.push(guardianId);
      await tx.studentGuardian.upsert({
        where: { studentId_guardianId: { studentId: form.id, guardianId } },
        create: {
          studentId: form.id,
          guardianId,
          relationship: g.relationship,
          isPrimary: i === 0,
        },
        update: { relationship: g.relationship, isPrimary: i === 0, deletedAt: null },
      });
    }
    await tx.studentGuardian.updateMany({
      where: { studentId: form.id, guardianId: { notIn: kept }, ...alive },
      data: { deletedAt: new Date() },
    });
  }
}
