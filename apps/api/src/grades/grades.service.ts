import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  DEFAULT_GRADE_FORMULA,
  defaultPeriodId,
  evaluationFormSchema,
  parseFormula,
  sheetProgress,
  type FormulaNode,
  type GradeProgress,
  gradeFormSchema,
  hasPermission,
  uuidv7,
  type EvaluationForm,
  type EvaluationType,
  type GradeForm,
  type GradeOptions,
  type GradeSheet,
  type OutboxChange,
  type PushResult,
} from '@ecole/shared';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { audit } from '../audit/audit.js';
import type { Tx } from '../access/accounts.js';
import type { SessionUser } from '../auth/auth.types.js';
import { schoolOf } from '../access/roles.service.js';
import { AcademicYearService } from '../school/academic-year.service.js';

const alive = { deletedAt: null } as const;
const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const TYPE_LABEL: Record<EvaluationType, string> = {
  INTERROGATION: 'Interrogation',
  DEVOIR: 'Devoir',
  COMPOSITION: 'Composition',
};

/** Refus d'une modification : elle reste « à corriger » sur le téléphone. */
class Rejected extends Error {}

/** Droits d'un utilisateur sur une matière d'une classe (enseignant affecté ou toutes les classes). */
function access(user: SessionUser, teacherId: string | null) {
  const mine = teacherId !== null && teacherId === user.id;
  const p = user.permissions;
  return {
    view:
      hasPermission(p, 'grades.view.all') ||
      hasPermission(p, 'grades.edit.all') ||
      (mine &&
        (hasPermission(p, 'grades.view.assigned') || hasPermission(p, 'grades.edit.assigned'))),
    edit: hasPermission(p, 'grades.edit.all') || (mine && hasPermission(p, 'grades.edit.assigned')),
  };
}

/** Évaluations et notes : options de saisie, grille, modifications reçues du téléphone. */
@Injectable()
export class GradesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly years: AcademicYearService,
  ) {}

  /** Matières d'une classe : programme de son niveau (et série), enseignant affecté. */
  private async subjectsOf(
    db: Tx | PrismaService,
    classroom: { id: string; levelId: string; seriesId: string | null },
  ) {
    const [program, assigned] = await Promise.all([
      db.subjectCoefficient.findMany({
        where: { levelId: classroom.levelId, seriesId: classroom.seriesId, ...alive },
        include: { subject: true },
        orderBy: [{ coefficient: 'desc' }, { subject: { name: 'asc' } }],
      }),
      db.classSubject.findMany({ where: { classroomId: classroom.id, ...alive } }),
    ]);
    return program
      .filter((c) => c.subject.deletedAt === null)
      .map((c) => ({
        id: c.subjectId,
        name: c.subject.name,
        teacherId: assigned.find((a) => a.subjectId === c.subjectId)?.teacherId ?? null,
      }));
  }

  async options(user: SessionUser): Promise<GradeOptions> {
    const schoolId = schoolOf(user);
    const yearId = await this.years.currentId(schoolId);
    if (!yearId) return { yearLabel: null, periods: [], classrooms: [] };
    const [year, classrooms] = await Promise.all([
      this.prisma.academicYear.findUniqueOrThrow({
        where: { id: yearId },
        include: { periods: { where: alive, orderBy: { index: 'asc' } } },
      }),
      this.prisma.classroom.findMany({
        where: { academicYearId: yearId, ...alive },
        orderBy: [{ level: { order: 'asc' } }, { name: 'asc' }],
      }),
    ]);
    const result: GradeOptions['classrooms'] = [];
    for (const c of classrooms) {
      const subjects = (await this.subjectsOf(this.prisma, c))
        .map((s) => ({ ...s, ...access(user, s.teacherId) }))
        .filter((s) => s.view)
        .map(({ id, name, edit }) => ({ id, name, canEdit: edit }));
      if (subjects.length > 0) result.push({ id: c.id, name: c.name, subjects });
    }
    return {
      yearLabel: year.label,
      periods: year.periods.map((p) => ({
        id: p.id,
        label: p.label,
        startDate: iso(p.startDate),
        locked: p.lockedAt !== null,
      })),
      classrooms: result,
    };
  }

  async sheet(
    user: SessionUser,
    q: { classroomId: string; subjectId: string; periodId: string },
  ): Promise<GradeSheet> {
    const schoolId = schoolOf(user);
    const classroom = await this.prisma.classroom.findFirst({
      where: { id: q.classroomId, ...alive, academicYear: { schoolId, ...alive } },
      include: { level: true, academicYear: { include: { school: true } } },
    });
    const period = await this.prisma.period.findFirst({
      where: { id: q.periodId, academicYearId: classroom?.academicYearId, ...alive },
    });
    if (!classroom || !period)
      throw new NotFoundException({ message: 'Classe ou période introuvable' });
    const subject = (await this.subjectsOf(this.prisma, classroom)).find(
      (s) => s.id === q.subjectId,
    );
    if (!subject) throw new NotFoundException({ message: 'Matière introuvable dans cette classe' });
    const rights = access(user, subject.teacherId);
    if (!rights.view)
      throw new ForbiddenException({ message: 'Vous n’avez pas accès à ces notes' });

    const [enrollments, evaluations] = await Promise.all([
      this.prisma.enrollment.findMany({
        where: { classroomId: classroom.id, status: 'ACTIVE', ...alive, student: alive },
        include: {
          student: { select: { id: true, matricule: true, lastName: true, firstNames: true } },
        },
        orderBy: [{ student: { lastName: 'asc' } }, { student: { firstNames: 'asc' } }],
      }),
      this.prisma.evaluation.findMany({
        where: { classroomId: classroom.id, subjectId: subject.id, periodId: period.id, ...alive },
        orderBy: [{ type: 'asc' }, { index: 'asc' }],
        include: { grades: { where: alive } },
      }),
    ]);
    return {
      classroom: { id: classroom.id, name: classroom.name },
      subject: { id: subject.id, name: subject.name },
      period: { id: period.id, label: period.label, locked: period.lockedAt !== null },
      formula:
        classroom.level.gradeFormula ??
        classroom.academicYear.school.gradeFormula ??
        DEFAULT_GRADE_FORMULA,
      canEdit: rights.edit && period.lockedAt === null,
      evaluations: evaluations.map((e) => ({
        id: e.id,
        type: e.type,
        index: e.index,
        date: iso(e.date),
      })),
      students: enrollments.map((e) => e.student),
      grades: evaluations.flatMap((e) =>
        e.grades.map((g) => ({
          evaluationId: e.id,
          studentId: g.studentId,
          value: g.value === null ? null : Number(g.value),
          absent: g.absent,
          version: g.version,
        })),
      ),
    };
  }

  /**
   * Matières incomplètes d'une période : toute l'école avec le droit de voir toutes les notes,
   * sinon les matières de l'enseignant et toutes celles de sa classe s'il en est professeur principal.
   */
  async progress(user: SessionUser, periodId?: string): Promise<GradeProgress> {
    const schoolId = schoolOf(user);
    const yearId = await this.years.currentId(schoolId);
    const scope = hasPermission(user.permissions, 'grades.view.all') ? 'ALL' : 'MINE';
    const empty: GradeProgress = { period: null, periods: [], scope, rows: [] };
    if (!yearId) return empty;
    const year = await this.prisma.academicYear.findUniqueOrThrow({
      where: { id: yearId },
      include: { periods: { where: alive, orderBy: { index: 'asc' } }, school: true },
    });
    const periods = year.periods.map((p) => ({
      id: p.id,
      label: p.label,
      startDate: iso(p.startDate),
      locked: p.lockedAt !== null,
    }));
    const period =
      periods.find((p) => p.id === periodId) ??
      periods.find((p) => p.id === defaultPeriodId(periods));
    const shown = periods.map(({ id, label, locked }) => ({ id, label, locked }));
    if (!period) return { ...empty, periods: shown };

    const classrooms = await this.prisma.classroom.findMany({
      where: { academicYearId: yearId, ...alive },
      include: {
        level: true,
        subjects: { where: alive, include: { teacher: { select: { fullName: true } } } },
        enrollments: {
          where: { status: 'ACTIVE', ...alive, student: alive },
          select: { studentId: true },
        },
        evaluations: {
          where: { periodId: period.id, ...alive },
          select: { id: true, subjectId: true, type: true, grades: { where: alive } },
        },
      },
      orderBy: [{ level: { order: 'asc' } }, { name: 'asc' }],
    });
    const programs = await this.prisma.subjectCoefficient.findMany({
      where: { ...alive, level: { schoolId, ...alive } },
      include: { subject: true },
      orderBy: [{ coefficient: 'desc' }, { subject: { name: 'asc' } }],
    });
    const formulas = new Map<string, FormulaNode | null>();
    const formulaOf = (source: string) => {
      if (!formulas.has(source))
        try {
          formulas.set(source, parseFormula(source));
        } catch {
          formulas.set(source, null);
        }
      return formulas.get(source)!;
    };

    const rows: GradeProgress['rows'] = [];
    for (const c of classrooms) {
      const principal = c.mainTeacherId === user.id;
      const formula = formulaOf(
        c.level.gradeFormula ?? year.school.gradeFormula ?? DEFAULT_GRADE_FORMULA,
      );
      const studentIds = c.enrollments.map((e) => e.studentId);
      for (const p of programs) {
        if (p.levelId !== c.levelId || p.seriesId !== c.seriesId || p.subject.deletedAt) continue;
        const assigned = c.subjects.find((a) => a.subjectId === p.subjectId);
        const mine = assigned?.teacherId === user.id;
        if (scope === 'MINE' && !mine && !principal) continue;
        const evaluations = c.evaluations.filter((e) => e.subjectId === p.subjectId);
        const result = sheetProgress({
          studentIds,
          evaluations,
          grades: evaluations.flatMap((e) =>
            e.grades.map((g) => ({
              evaluationId: e.id,
              studentId: g.studentId,
              value: g.value === null ? null : Number(g.value),
              absent: g.absent,
            })),
          ),
          formula,
        });
        rows.push({
          classroomId: c.id,
          classroomName: c.name,
          subjectId: p.subjectId,
          subjectName: p.subject.name,
          teacherName: assigned?.teacher?.fullName ?? null,
          mine: access(user, assigned?.teacherId ?? null).edit,
          students: studentIds.length,
          ...result,
        });
      }
    }
    return {
      period: { id: period.id, label: period.label, locked: period.locked },
      periods: shown,
      scope,
      rows,
    };
  }

  // ───────────── Synchronisation ─────────────

  /** Une évaluation ou une note reçue du téléphone ; réussit ou échoue seule. */
  async apply(user: SessionUser, change: OutboxChange): Promise<PushResult> {
    const schoolId = schoolOf(user);
    const result = (status: PushResult['status'], extra: Partial<PushResult> = {}): PushResult => ({
      changeId: change.id,
      status,
      ...extra,
    });
    const parsed =
      change.entity === 'evaluation'
        ? evaluationFormSchema.safeParse(change.payload)
        : gradeFormSchema.safeParse(change.payload);
    if (!parsed.success)
      return result('rejected', { message: parsed.error.issues[0]?.message ?? 'Saisie invalide' });
    const data = parsed.data;

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT 1 FROM "School" WHERE id = ${schoolId}::uuid FOR UPDATE`;
          if (await tx.syncReceipt.findUnique({ where: { id: change.id } }))
            return result('duplicate');
          const actor = { schoolId, userId: user.id };
          const status =
            'type' in data
              ? await this.createEvaluation(tx, user, actor, change.entityId, data)
              : await this.saveGrade(tx, user, actor, change, data);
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
              ? { message: 'Note modifiée entre-temps par une autre personne : sa note est gardée' }
              : {},
          );
        },
        { timeout: 20_000 },
      );
    } catch (error) {
      if (error instanceof Rejected) return result('rejected', { message: error.message });
      throw error;
    }
  }

  /** Classe, matière et période cohérentes, droit de saisie, période non verrouillée. */
  private async target(
    tx: Tx,
    user: SessionUser,
    schoolId: string,
    q: { classroomId: string; subjectId: string; periodId: string },
  ) {
    const classroom = await tx.classroom.findFirst({
      where: { id: q.classroomId, ...alive, academicYear: { schoolId, isCurrent: true, ...alive } },
    });
    if (!classroom) throw new Rejected('Classe introuvable dans l’année en cours');
    const period = await tx.period.findFirst({
      where: { id: q.periodId, academicYearId: classroom.academicYearId, ...alive },
    });
    if (!period) throw new Rejected('Période introuvable');
    const subject = (await this.subjectsOf(tx, classroom)).find((s) => s.id === q.subjectId);
    if (!subject) throw new Rejected('Matière introuvable dans cette classe');
    if (!access(user, subject.teacherId).edit)
      throw new Rejected('Vous n’avez pas le droit de saisir les notes de cette matière');
    if (period.lockedAt)
      throw new Rejected(`Le ${period.label} est verrouillé : notes non modifiables`);
    return { classroom, period, subject };
  }

  private async createEvaluation(
    tx: Tx,
    user: SessionUser,
    actor: { schoolId: string; userId: string },
    id: string,
    form: EvaluationForm,
  ): Promise<'applied'> {
    if (form.id !== id) throw new Rejected('Évaluation invalide');
    if (await tx.evaluation.findUnique({ where: { id } })) return 'applied';
    const { classroom, period, subject } = await this.target(tx, user, actor.schoolId, form);
    // Numéro suivant : deux téléphones hors ligne ne se gênent pas.
    const last = await tx.evaluation.aggregate({
      where: {
        classroomId: classroom.id,
        subjectId: subject.id,
        periodId: period.id,
        type: form.type,
      },
      _max: { index: true },
    });
    const index = (last._max.index ?? 0) + 1;
    await tx.evaluation.create({
      data: {
        id,
        classroomId: classroom.id,
        subjectId: subject.id,
        periodId: period.id,
        type: form.type,
        index,
        date: form.date ? new Date(form.date) : null,
      },
    });
    await audit(tx, {
      ...actor,
      action: 'evaluation.create',
      entity: 'evaluation',
      entityId: id,
      entityLabel: `${TYPE_LABEL[form.type]} ${index} · ${subject.name} · ${classroom.name} · ${period.label}`,
    });
    return 'applied';
  }

  /**
   * Note d'un élève. Une note déjà saisie par une autre personne depuis la version connue
   * du téléphone est gardée (conflit noté pour l'administration) ; ses propres corrections
   * successives passent. Toute modification d'une note existante est inscrite au journal.
   */
  private async saveGrade(
    tx: Tx,
    user: SessionUser,
    actor: { schoolId: string; userId: string },
    change: OutboxChange,
    form: GradeForm,
  ): Promise<'applied' | 'conflict'> {
    const evaluation = await tx.evaluation.findFirst({
      where: {
        id: form.evaluationId,
        ...alive,
        classroom: { academicYear: { schoolId: actor.schoolId } },
      },
    });
    if (!evaluation) throw new Rejected('Évaluation introuvable');
    const { classroom, period, subject } = await this.target(tx, user, actor.schoolId, evaluation);
    const enrolled = await tx.enrollment.findFirst({
      where: { studentId: form.studentId, classroomId: classroom.id, status: 'ACTIVE', ...alive },
      include: { student: true },
    });
    if (!enrolled) throw new Rejected('Élève absent de cette classe');

    const existing = await tx.grade.findUnique({
      where: { evaluationId_studentId: { evaluationId: evaluation.id, studentId: form.studentId } },
    });
    const label = `${enrolled.student.lastName} ${enrolled.student.firstNames} · ${TYPE_LABEL[evaluation.type]} ${evaluation.index} · ${subject.name} · ${period.label}`;
    const show = (g: { value: unknown; absent: boolean } | null) =>
      g?.absent ? 'Abs' : g?.value == null ? null : Number(g.value);

    if (existing && existing.version !== change.baseVersion && existing.enteredById !== user.id) {
      await tx.syncConflict.create({
        data: {
          id: uuidv7(),
          schoolId: actor.schoolId,
          entity: 'grade',
          entityId: existing.id,
          clientValue: form as unknown as Prisma.InputJsonValue,
          serverValue: { value: show(existing), version: existing.version },
          userId: actor.userId,
        },
      });
      await audit(tx, {
        ...actor,
        action: 'sync.conflict',
        entity: 'grade',
        entityId: existing.id,
        entityLabel: label,
      });
      return 'conflict';
    }

    const data = {
      value: form.value === null ? null : new Prisma.Decimal(form.value),
      absent: form.absent,
      enteredById: user.id,
      deletedAt: null,
    };
    if (existing) {
      if (show(existing) === show(form) && existing.deletedAt === null) return 'applied';
      await tx.grade.update({
        where: { id: existing.id },
        data: { ...data, version: { increment: 1 } },
      });
      if (show(existing) !== null)
        await audit(tx, {
          ...actor,
          action: 'grade.update',
          entity: 'grade',
          entityId: existing.id,
          entityLabel: label,
          oldValue: { note: show(existing) },
          newValue: { note: show(form) },
        });
    } else
      await tx.grade.create({
        data: {
          id: change.entityId,
          evaluationId: evaluation.id,
          studentId: form.studentId,
          ...data,
        },
      });
    return 'applied';
  }
}
