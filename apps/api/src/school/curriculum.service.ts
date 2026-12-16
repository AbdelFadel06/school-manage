import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  BENIN_CATALOG,
  BENIN_SERIES,
  uuidv7,
  type CatalogSubject,
  type ClassroomCreate,
  type ClassroomUpdate,
  type ClassSubjectsInput,
  type Curriculum,
  type Cycle,
  type LevelFormulaInput,
  type ProgramInput,
} from '@ecole/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { audit } from '../audit/audit.js';
import type { Tx } from '../access/accounts.js';
import { AcademicYearService } from './academic-year.service.js';
import type { SchoolActor } from './school-settings.service.js';

const alive = { deletedAt: null } as const;
const bump = { version: { increment: 1 } } as const;
const removed = () => ({ deletedAt: new Date(), ...bump });

const fieldConflict = (field: string, message: string) =>
  new ConflictException({ message, errors: { [field]: message } });

/** Rôles qui enseignent : leurs titulaires sont proposés comme enseignants d'une classe. */
const teachingMember = (schoolId: string) => ({
  schoolId,
  isActive: true,
  ...alive,
  user: { isActive: true, ...alive },
  role: { permissions: { has: 'grades.edit.assigned' } },
});

/** Cycles, niveaux, matières, coefficients et classes de l'école active. */
@Injectable()
export class CurriculumService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly years: AcademicYearService,
  ) {}

  async get(schoolId: string): Promise<Curriculum> {
    const yearId = await this.years.currentId(schoolId);
    const own = { schoolId, ...alive };
    const [school, year, levels, series, subjects, coefficients, classrooms, teachers] =
      await Promise.all([
        this.prisma.school.findUniqueOrThrow({
          where: { id: schoolId },
          select: { gradeFormula: true },
        }),
        yearId ? this.prisma.academicYear.findUnique({ where: { id: yearId } }) : null,
        this.prisma.level.findMany({ where: own, orderBy: { order: 'asc' } }),
        this.prisma.series.findMany({ where: own, orderBy: { code: 'asc' } }),
        this.prisma.subject.findMany({ where: own, orderBy: { name: 'asc' } }),
        this.prisma.subjectCoefficient.findMany({
          where: { ...alive, level: own },
          orderBy: [{ coefficient: 'desc' }, { subject: { name: 'asc' } }],
        }),
        yearId
          ? this.prisma.classroom.findMany({
              where: { academicYearId: yearId, ...alive },
              orderBy: { name: 'asc' },
              include: {
                subjects: { where: alive },
                _count: { select: { enrollments: { where: { ...alive, status: 'ACTIVE' } } } },
              },
            })
          : [],
        this.prisma.membership.findMany({
          where: teachingMember(schoolId),
          select: { user: { select: { id: true, fullName: true } } },
          orderBy: { user: { fullName: 'asc' } },
        }),
      ]);
    const previous =
      year && classrooms.length === 0 ? await this.previousWithClasses(schoolId, year.label) : null;

    const programs = new Map<string, Curriculum['programs'][number]>();
    for (const c of coefficients) {
      const key = `${c.levelId}:${c.seriesId ?? ''}`;
      const program = programs.get(key) ?? {
        levelId: c.levelId,
        seriesId: c.seriesId,
        subjects: [],
      };
      program.subjects.push({ subjectId: c.subjectId, coefficient: c.coefficient });
      programs.set(key, program);
    }
    return {
      yearLabel: year?.label ?? null,
      copyFrom: previous?.label ?? null,
      schoolFormula: school.gradeFormula,
      levels: levels.map(({ id, name, cycle, gradeFormula }) => ({
        id,
        name,
        cycle,
        gradeFormula,
      })),
      series: series.map(({ id, code }) => ({ id, code })),
      subjects: subjects.map(({ id, name }) => ({ id, name })),
      programs: [...programs.values()],
      classrooms: classrooms.map((c) => ({
        id: c.id,
        name: c.name,
        levelId: c.levelId,
        seriesId: c.seriesId,
        capacity: c.capacity,
        mainTeacherId: c.mainTeacherId,
        studentCount: c._count.enrollments,
        subjects: c.subjects.map(({ subjectId, teacherId, coefficientOverride }) => ({
          subjectId,
          teacherId,
          coefficientOverride,
        })),
      })),
      teachers: teachers.map(({ user }) => ({ id: user.id, name: user.fullName })),
    };
  }

  // ───────────── Cycles ─────────────

  /** Crée les niveaux du cycle et préremplit matières et coefficients (2nd cycle : à la 1re classe). */
  async addCycle(actor: SchoolActor, cycle: Cycle): Promise<void> {
    const catalog = BENIN_CATALOG.find((c) => c.cycle === cycle);
    if (!catalog) throw new NotFoundException({ message: 'Cycle introuvable' });
    await this.write(actor.schoolId, async (tx) => {
      const { schoolId } = actor;
      if ((await tx.level.count({ where: { schoolId, cycle, ...alive } })) > 0) return;
      for (const item of catalog.levels) {
        const level = await tx.level.upsert({
          where: { schoolId_name: { schoolId, name: item.name } },
          create: { id: uuidv7(), schoolId, name: item.name, cycle, order: item.order },
          update: { deletedAt: null, ...bump },
        });
        if (item.subjects) await this.prefill(tx, schoolId, level.id, null, item.subjects);
      }
      await audit(tx, {
        ...actor,
        action: 'cycle.add',
        entity: 'cycle',
        entityLabel: catalog.label,
      });
    });
  }

  /** Retire un cycle que l'école n'utilise pas. Ses coefficients sont conservés (retour possible). */
  async removeCycle(actor: SchoolActor, cycle: Cycle): Promise<void> {
    await this.write(actor.schoolId, async (tx) => {
      const where = { schoolId: actor.schoolId, cycle, ...alive };
      const classes = await tx.classroom.count({ where: { ...alive, level: where } });
      if (classes > 0)
        throw new ConflictException({ message: 'Ce cycle contient des classes : il reste actif' });
      const { count } = await tx.level.updateMany({ where, data: removed() });
      if (count === 0) return;
      await audit(tx, {
        ...actor,
        action: 'cycle.remove',
        entity: 'cycle',
        entityLabel: BENIN_CATALOG.find((c) => c.cycle === cycle)?.label,
      });
    });
  }

  // ───────────── Matières et coefficients ─────────────

  async saveProgram(actor: SchoolActor, input: ProgramInput): Promise<void> {
    await this.write(actor.schoolId, async (tx) => {
      const { schoolId } = actor;
      const level = await this.level(tx, schoolId, input.levelId);
      const series = input.seriesId
        ? await tx.series.findFirst({ where: { id: input.seriesId, schoolId, ...alive } })
        : null;
      if ((input.seriesId && !series) || (level.cycle === 'SECONDAIRE_2') !== (series !== null))
        throw new NotFoundException({ message: 'Série introuvable' });

      const before = await this.program(tx, level.id, input.seriesId);
      const wanted = new Map<string, number>();
      for (const s of input.subjects)
        wanted.set(await this.subject(tx, schoolId, s.name), s.coefficient);

      const gone = before.filter((c) => !wanted.has(c.subjectId));
      const graded = await tx.evaluation.findFirst({
        where: {
          ...alive,
          subjectId: { in: gone.map((c) => c.subjectId) },
          classroom: {
            levelId: level.id,
            seriesId: input.seriesId,
            academicYear: { schoolId, isCurrent: true },
          },
        },
        include: { subject: true },
      });
      if (graded)
        throw new ConflictException({
          message: `${graded.subject.name} a déjà des notes cette année : impossible de la retirer`,
        });

      await tx.subjectCoefficient.updateMany({
        where: { id: { in: gone.map((c) => c.id) } },
        data: removed(),
      });
      // Les enseignants et exceptions de la matière retirée n'ont plus lieu d'être.
      await tx.classSubject.updateMany({
        where: {
          ...alive,
          subjectId: { in: gone.map((c) => c.subjectId) },
          classroom: {
            levelId: level.id,
            seriesId: input.seriesId,
            academicYear: { schoolId, isCurrent: true },
          },
        },
        data: removed(),
      });
      for (const [subjectId, coefficient] of wanted)
        await this.coefficient(tx, level.id, input.seriesId, subjectId, coefficient);

      const view = (rows: Array<{ name: string; coefficient: number }>) =>
        Object.fromEntries(rows.map((r) => [r.name, r.coefficient]));
      const after = await this.program(tx, level.id, input.seriesId);
      const oldValue = view(before.map((c) => ({ name: c.subject.name, ...c })));
      const newValue = view(after.map((c) => ({ name: c.subject.name, ...c })));
      const key = (v: Record<string, number>) => JSON.stringify(Object.entries(v).sort());
      if (key(oldValue) === key(newValue)) return;
      await audit(tx, {
        ...actor,
        action: 'program.update',
        entity: 'program',
        entityId: level.id,
        entityLabel: series ? `${level.name} ${series.code}` : level.name,
        oldValue,
        newValue,
      });
    });
  }

  async saveFormula(
    actor: SchoolActor,
    id: string,
    { gradeFormula }: LevelFormulaInput,
  ): Promise<void> {
    await this.write(actor.schoolId, async (tx) => {
      const level = await this.level(tx, actor.schoolId, id);
      if (level.gradeFormula === gradeFormula) return;
      await tx.level.update({ where: { id }, data: { gradeFormula, ...bump } });
      await audit(tx, {
        ...actor,
        action: 'level.formula',
        entity: 'level',
        entityId: id,
        entityLabel: level.name,
        oldValue: { gradeFormula: level.gradeFormula },
        newValue: { gradeFormula },
      });
    });
  }

  // ───────────── Classes ─────────────

  async createClassroom(actor: SchoolActor, input: ClassroomCreate): Promise<void> {
    const { schoolId } = actor;
    const academicYearId = await this.currentYear(schoolId);
    await this.write(schoolId, async (tx) => {
      const level = await this.level(tx, schoolId, input.levelId);
      let seriesId: string | null = null;
      if (level.cycle === 'SECONDAIRE_2') {
        if (!input.seriesCode) throw fieldConflict('seriesCode', 'Choisissez la série');
        seriesId = await this.series(tx, schoolId, level, input.seriesCode);
      }
      const id = await this.insertClassroom(tx, {
        academicYearId,
        levelId: level.id,
        seriesId,
        name: input.name,
        capacity: input.capacity,
      });
      await audit(tx, {
        ...actor,
        action: 'class.create',
        entity: 'classroom',
        entityId: id,
        entityLabel: input.name,
      });
    });
  }

  async updateClassroom(actor: SchoolActor, id: string, input: ClassroomUpdate): Promise<void> {
    await this.write(actor.schoolId, async (tx) => {
      const before = await this.classroom(tx, actor.schoolId, id);
      if (before.name !== input.name) {
        const taken = await this.sameName(tx, before.academicYearId, input.name);
        if (taken && taken.id !== id) {
          if (!taken.deletedAt) throw fieldConflict('name', 'Cette classe existe déjà');
          await this.freeName(tx, taken);
        }
      }
      if (input.mainTeacherId !== before.mainTeacherId)
        await this.checkTeachers(tx, actor.schoolId, [input.mainTeacherId]);
      const { name, capacity, mainTeacherId } = input;
      const data = { name, capacity, mainTeacherId };
      await tx.classroom.update({ where: { id }, data: { ...data, ...bump } });
      await audit(tx, {
        ...actor,
        action: 'class.update',
        entity: 'classroom',
        entityId: id,
        entityLabel: name,
        oldValue: {
          name: before.name,
          capacity: before.capacity,
          mainTeacherId: before.mainTeacherId,
        },
        newValue: data,
      });
    });
  }

  async saveClassSubjects(
    actor: SchoolActor,
    id: string,
    { subjects }: ClassSubjectsInput,
  ): Promise<void> {
    await this.write(actor.schoolId, async (tx) => {
      const classroom = await this.classroom(tx, actor.schoolId, id);
      const program = await this.program(tx, classroom.levelId, classroom.seriesId);
      const inProgram = new Map(program.map((c) => [c.subjectId, c.subject.name]));
      if (subjects.some((s) => !inProgram.has(s.subjectId)))
        throw new ConflictException({
          message: 'Les matières du niveau ont changé : rechargez la page',
        });
      const rows = await tx.classSubject.findMany({ where: { classroomId: id } });
      const before = rows.filter((r) => r.deletedAt === null);
      const old = new Map(before.map((r) => [r.subjectId, r.teacherId]));
      // Un enseignant déjà en place peut rester, même si son compte vient d'être désactivé.
      await this.checkTeachers(
        tx,
        actor.schoolId,
        subjects.filter((s) => s.teacherId !== old.get(s.subjectId)).map((s) => s.teacherId),
      );

      const useful = subjects.filter((s) => s.teacherId || s.coefficientOverride !== null);
      const kept = useful.map((s) => s.subjectId);
      await tx.classSubject.updateMany({
        where: { classroomId: id, ...alive, subjectId: { notIn: kept } },
        data: removed(),
      });
      for (const { subjectId, teacherId, coefficientOverride } of useful)
        await tx.classSubject.upsert({
          where: { classroomId_subjectId: { classroomId: id, subjectId } },
          create: { id: uuidv7(), classroomId: id, subjectId, teacherId, coefficientOverride },
          update: { teacherId, coefficientOverride, deletedAt: null, ...bump },
        });
      const teacherIds = [...before, ...useful].flatMap((r) => r.teacherId ?? []);
      const users = await tx.user.findMany({
        where: { id: { in: teacherIds } },
        select: { id: true, fullName: true },
      });
      const names = new Map(users.map((u) => [u.id, u.fullName]));
      const view = (
        list: Array<{
          subjectId: string;
          teacherId: string | null;
          coefficientOverride: number | null;
        }>,
      ) =>
        Object.fromEntries(
          list.map((r) => [
            inProgram.get(r.subjectId) ?? r.subjectId,
            {
              teacher: r.teacherId ? (names.get(r.teacherId) ?? null) : null,
              coefficient: r.coefficientOverride,
            },
          ]),
        );
      await audit(tx, {
        ...actor,
        action: 'class.subjects',
        entity: 'classroom',
        entityId: id,
        entityLabel: classroom.name,
        oldValue: view(before),
        newValue: view(useful),
      });
    });
  }

  async deleteClassroom(actor: SchoolActor, id: string): Promise<void> {
    await this.write(actor.schoolId, async (tx) => {
      const classroom = await this.classroom(tx, actor.schoolId, id);
      const [students, evaluations] = await Promise.all([
        tx.enrollment.count({ where: { classroomId: id, ...alive } }),
        tx.evaluation.count({ where: { classroomId: id, ...alive } }),
      ]);
      if (students + evaluations > 0)
        throw new ConflictException({
          message: `${classroom.name} a déjà des élèves ou des notes : impossible de la supprimer`,
        });
      await tx.classroom.update({ where: { id }, data: removed() });
      await tx.classSubject.updateMany({
        where: { classroomId: id, ...alive },
        data: removed(),
      });
      await audit(tx, {
        ...actor,
        action: 'class.delete',
        entity: 'classroom',
        entityId: id,
        entityLabel: classroom.name,
      });
    });
  }

  /** Nouvelle année : mêmes classes que la précédente, sans élèves ni enseignants. */
  async copyClassrooms(actor: SchoolActor): Promise<void> {
    const { schoolId } = actor;
    const yearId = await this.currentYear(schoolId);
    await this.write(schoolId, async (tx) => {
      const year = await tx.academicYear.findUniqueOrThrow({ where: { id: yearId } });
      const existing = await tx.classroom.count({ where: { academicYearId: yearId, ...alive } });
      const previous = await this.previousWithClasses(schoolId, year.label, tx);
      if (existing > 0 || !previous)
        throw new ConflictException({ message: 'Aucune classe à reprendre' });
      const source = await tx.classroom.findMany({
        where: { academicYearId: previous.id, ...alive, level: alive },
      });
      for (const { levelId, seriesId, name, capacity } of source)
        await this.insertClassroom(tx, {
          academicYearId: yearId,
          levelId,
          seriesId,
          name,
          capacity,
        });
      await audit(tx, {
        ...actor,
        action: 'class.copy',
        entity: 'academicYear',
        entityId: yearId,
        entityLabel: `${previous.label} → ${year.label}`,
      });
    });
  }

  // ───────────── Outils ─────────────

  /** Une écriture à la fois par école : pas de doublons de classes, matières ou coefficients. */
  private async write(schoolId: string, work: (tx: Tx) => Promise<void>): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM "School" WHERE id = ${schoolId}::uuid FOR UPDATE`;
        await work(tx);
      },
      { timeout: 20_000 },
    );
  }

  private async currentYear(schoolId: string): Promise<string> {
    const id = await this.years.currentId(schoolId);
    if (!id) throw new ConflictException({ message: 'Ouvrez d’abord l’année scolaire' });
    return id;
  }

  private previousWithClasses(
    schoolId: string,
    label: string,
    db: Tx | PrismaService = this.prisma,
  ) {
    return db.academicYear.findFirst({
      where: { schoolId, ...alive, label: { lt: label }, classrooms: { some: alive } },
      orderBy: { label: 'desc' },
    });
  }

  private async level(tx: Tx, schoolId: string, id: string) {
    const level = await tx.level.findFirst({ where: { id, schoolId, ...alive } });
    if (!level) throw new NotFoundException({ message: 'Niveau introuvable' });
    return level;
  }

  /** Classe de l'année en cours de l'école active (les années passées ne changent plus). */
  private async classroom(tx: Tx, schoolId: string, id: string) {
    const classroom = await tx.classroom.findFirst({
      where: { id, ...alive, academicYear: { schoolId, isCurrent: true } },
    });
    if (!classroom) throw new NotFoundException({ message: 'Classe introuvable' });
    return classroom;
  }

  private program(tx: Tx, levelId: string, seriesId: string | null) {
    return tx.subjectCoefficient.findMany({
      where: { levelId, seriesId, ...alive },
      include: { subject: true },
    });
  }

  /** Série de l'école, créée à sa première utilisation, avec les coefficients du catalogue. */
  private async series(
    tx: Tx,
    schoolId: string,
    level: { id: string; name: string },
    code: string,
  ): Promise<string> {
    const known = BENIN_SERIES.find((s) => s.code === code);
    if (!known) throw fieldConflict('seriesCode', 'Série inconnue');
    const { id } = await tx.series.upsert({
      where: { schoolId_code: { schoolId, code } },
      create: { id: uuidv7(), schoolId, code, name: known.name },
      update: { deletedAt: null },
    });
    const subjects = BENIN_CATALOG.flatMap((c) => c.levels).find((l) => l.name === level.name)
      ?.subjectsBySeries?.[code];
    if (subjects) await this.prefill(tx, schoolId, level.id, id, subjects);
    return id;
  }

  /** Préremplit un niveau (+ série) jamais paramétré ; ne touche pas à ce que l'école a déjà réglé. */
  private async prefill(
    tx: Tx,
    schoolId: string,
    levelId: string,
    seriesId: string | null,
    subjects: readonly CatalogSubject[],
  ): Promise<void> {
    if ((await tx.subjectCoefficient.count({ where: { levelId, seriesId } })) > 0) return;
    for (const s of subjects) {
      const subjectId = await this.subject(tx, schoolId, s.name, s.shortName);
      await this.coefficient(tx, levelId, seriesId, subjectId, s.coefficient);
    }
  }

  /** Matière de l'école portant ce nom (majuscules ignorées), créée si besoin. */
  private async subject(
    tx: Tx,
    schoolId: string,
    name: string,
    shortName = name.slice(0, 12).trim(),
  ): Promise<string> {
    const found = await tx.subject.findFirst({
      where: { schoolId, name: { equals: name, mode: 'insensitive' } },
    });
    if (found) {
      if (found.deletedAt)
        await tx.subject.update({ where: { id: found.id }, data: { deletedAt: null, ...bump } });
      return found.id;
    }
    const id = uuidv7();
    await tx.subject.create({ data: { id, schoolId, name, shortName } });
    return id;
  }

  /** Pas d'upsert : avec une série NULL, l'index unique de PostgreSQL ne voit pas les doublons. */
  private async coefficient(
    tx: Tx,
    levelId: string,
    seriesId: string | null,
    subjectId: string,
    coefficient: number,
  ): Promise<void> {
    const found = await tx.subjectCoefficient.findFirst({
      where: { levelId, seriesId, subjectId },
    });
    if (!found)
      await tx.subjectCoefficient.create({
        data: { id: uuidv7(), levelId, seriesId, subjectId, coefficient },
      });
    else if (found.coefficient !== coefficient || found.deletedAt)
      await tx.subjectCoefficient.update({
        where: { id: found.id },
        data: { coefficient, deletedAt: null, ...bump },
      });
  }

  private sameName(tx: Tx, academicYearId: string, name: string) {
    return tx.classroom.findFirst({
      where: { academicYearId, name: { equals: name, mode: 'insensitive' } },
      orderBy: { deletedAt: { sort: 'desc', nulls: 'first' } }, // une classe existante d'abord
    });
  }

  /** Une classe supprimée garde son nom (index unique) : il est libéré pour la nouvelle. */
  private async freeName(tx: Tx, classroom: { id: string; name: string }): Promise<void> {
    await tx.classroom.update({
      where: { id: classroom.id },
      data: { name: `${classroom.name} (supprimée ${classroom.id.slice(-6)})` },
    });
  }

  private async insertClassroom(
    tx: Tx,
    data: {
      academicYearId: string;
      levelId: string;
      seriesId: string | null;
      name: string;
      capacity: number | null;
    },
  ): Promise<string> {
    const taken = await this.sameName(tx, data.academicYearId, data.name);
    if (taken && !taken.deletedAt) throw fieldConflict('name', 'Cette classe existe déjà');
    if (taken) await this.freeName(tx, taken);
    const id = uuidv7();
    await tx.classroom.create({ data: { id, ...data } });
    return id;
  }

  private async checkTeachers(
    tx: Tx,
    schoolId: string,
    ids: readonly (string | null)[],
  ): Promise<void> {
    const wanted = new Set(ids.filter((id) => id !== null));
    if (wanted.size === 0) return;
    const found = await tx.membership.count({
      where: { ...teachingMember(schoolId), userId: { in: [...wanted] } },
    });
    if (found !== wanted.size)
      throw new ConflictException({ message: 'Cet enseignant n’est pas disponible' });
  }
}
