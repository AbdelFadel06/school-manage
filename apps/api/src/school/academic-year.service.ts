import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  academicYearInputFor,
  formatDate,
  isOpeningDue,
  isYearEnded,
  nextYearLabel,
  openDateFor,
  openDateRange,
  PERIOD_COUNT,
  periodLabel,
  periodStatus,
  todayIsoDate,
  uuidv7,
  type AcademicYearInput,
  type AcademicYears,
  type PeriodType,
  type YearInfo,
  type YearModeInput,
} from '@ecole/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { audit } from '../audit/audit.js';
import type { Tx } from '../access/accounts.js';
import type { SchoolActor } from './school-settings.service.js';

const iso = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null;
const date = (value: string | null) => (value ? new Date(value) : null);

const LAST_SELECT = { label: true, startDate: true, endDate: true, periodType: true } as const;
type LastYear = YearInfo & { periodType: PeriodType };
const lastInfo = (year: {
  label: string;
  startDate: Date | null;
  endDate: Date | null;
  periodType: PeriodType;
}): LastYear => ({ ...year, startDate: iso(year.startDate), endDate: iso(year.endDate) });

const fieldConflict = (field: string, message: string) =>
  new ConflictException({ message, errors: { [field]: message } });

const INCLUDE = {
  periods: {
    where: { deletedAt: null },
    orderBy: { index: 'asc' },
    include: {
      lockedBy: { select: { fullName: true } },
      // Une évaluation notée suffit à savoir que la période a des notes.
      evaluations: {
        where: { deletedAt: null, grades: { some: { deletedAt: null } } },
        select: { id: true },
        take: 1,
      },
      _count: { select: { evaluations: { where: { deletedAt: null } } } },
    },
  },
} as const;

/** Années scolaires de l'école active : dates, périodes, verrouillage. */
@Injectable()
export class AcademicYearService {
  constructor(private readonly prisma: PrismaService) {}

  /** Années de l'école, de la plus récente à la plus ancienne. */
  async list(schoolId: string): Promise<AcademicYears> {
    await this.ensureCurrent(schoolId);
    const school = await this.prisma.school.findUniqueOrThrow({
      where: { id: schoolId },
      select: { yearMode: true, yearOpenDay: true },
    });
    const rows = await this.prisma.academicYear.findMany({
      where: { schoolId, deletedAt: null },
      include: INCLUDE,
      orderBy: { label: 'desc' },
    });
    const years = rows.map((y) => ({
      id: y.id,
      label: y.label,
      startDate: iso(y.startDate),
      endDate: iso(y.endDate),
      periodType: y.periodType,
      isCurrent: y.isCurrent,
      hasEvaluations: y.periods.some((p) => p._count.evaluations > 0),
      periods: y.periods.map((p) => ({
        id: p.id,
        index: p.index,
        label: p.label,
        startDate: iso(p.startDate),
        endDate: iso(p.endDate),
        hasGrades: p.evaluations.length > 0,
        lockedAt: p.lockedAt?.toISOString() ?? null,
        lockedByName: p.lockedBy?.fullName ?? null,
      })),
    }));
    const last = years[0] ?? null;
    return {
      mode: school.yearMode,
      nextLabel: !last || isYearEnded(last) ? nextYearLabel(last) : null,
      openDate: last && openDateFor(last, school.yearOpenDay),
      years,
    };
  }

  /** Année en cours (identifiant), créée si besoin en mode automatique. Null si l'école n'en a pas. */
  async currentId(schoolId: string): Promise<string | null> {
    await this.ensureCurrent(schoolId);
    const year = await this.prisma.academicYear.findFirst({
      where: { schoolId, isCurrent: true, deletedAt: null },
      select: { id: true },
    });
    return year?.id ?? null;
  }

  async setMode(actor: SchoolActor, { mode, openDate }: YearModeInput): Promise<void> {
    await this.write(actor.schoolId, async (tx) => {
      const school = await tx.school.findUniqueOrThrow({ where: { id: actor.schoolId } });
      const last = await this.last(tx, actor.schoolId);
      if (openDate && last) {
        const { min, max } = openDateRange(last);
        if (openDate < min || openDate > max)
          throw fieldConflict(
            'openDate',
            `Choisissez une date entre le ${formatDate(min)} et le ${formatDate(max)}`,
          );
      }
      const openDay = openDate?.slice(5) ?? school.yearOpenDay;
      if (school.yearMode === mode && school.yearOpenDay === openDay) return;
      await tx.school.update({
        where: { id: actor.schoolId },
        data: { yearMode: mode, yearOpenDay: openDay, version: { increment: 1 } },
      });
      await audit(tx, {
        ...actor,
        action: mode === 'AUTO' ? 'year.mode_auto' : 'year.mode_manual',
        entity: 'school',
        entityId: actor.schoolId,
        entityLabel: school.name,
        oldValue: { mode: school.yearMode, openDay: school.yearOpenDay },
        newValue: { mode, openDay },
      });
    });
  }

  /** Création à la main : seulement si la dernière année est terminée. */
  async create(actor: SchoolActor): Promise<void> {
    await this.write(actor.schoolId, async (tx) => {
      const last = await this.last(tx, actor.schoolId);
      if (last && !isYearEnded(last))
        throw new ConflictException({ message: `L’année ${last.label} n’est pas terminée` });
      await this.insert(tx, actor, last, 'year.create');
    });
  }

  async update(actor: SchoolActor, id: string, body: AcademicYearInput): Promise<void> {
    await this.write(actor.schoolId, async (tx) => {
      const year = await this.find(tx, actor.schoolId, id);
      const { label } = year;
      const input = new ZodValidationPipe<AcademicYearInput>(academicYearInputFor(label)).transform(
        body,
      );
      // Une fin déjà passée terminerait l'année en cours par erreur de saisie.
      if (
        year.isCurrent &&
        input.endDate &&
        input.endDate !== iso(year.endDate) &&
        input.endDate < todayIsoDate()
      )
        throw fieldConflict('endDate', 'La fin de l’année en cours ne peut pas être déjà passée');

      const typeChanged = input.periodType !== year.periodType;
      if (typeChanged && year.periods.some((p) => p._count.evaluations > 0))
        throw new ConflictException({
          message: 'Des évaluations existent déjà : le découpage de l’année ne peut plus changer',
        });
      for (const p of year.periods.filter((p) => p.lockedAt)) {
        const next = input.periods[p.index - 1];
        if (typeChanged || next?.startDate !== iso(p.startDate) || next.endDate !== iso(p.endDate))
          throw new ConflictException({
            message: `${p.label} est verrouillé : déverrouillez-le avant de le modifier`,
          });
      }

      await tx.academicYear.update({
        where: { id },
        data: {
          startDate: date(input.startDate),
          endDate: date(input.endDate),
          periodType: input.periodType,
          version: { increment: 1 },
        },
      });
      await this.savePeriods(tx, id, input);
      await audit(tx, {
        ...actor,
        action: 'year.update',
        entity: 'academicYear',
        entityId: id,
        entityLabel: label,
        oldValue: {
          startDate: iso(year.startDate),
          endDate: iso(year.endDate),
          periodType: year.periodType,
          periods: year.periods.map((p) => ({
            startDate: iso(p.startDate),
            endDate: iso(p.endDate),
          })),
        },
        newValue: input,
      });
    });
  }

  async setLocked(
    actor: SchoolActor,
    yearId: string,
    periodId: string,
    lock: { locked: true } | { locked: false; reason: string },
  ): Promise<void> {
    await this.write(actor.schoolId, async (tx) => {
      const year = await this.find(tx, actor.schoolId, yearId);
      const period = year.periods.find((p) => p.id === periodId);
      if (!period) throw new NotFoundException({ message: 'Période introuvable' });
      if ((period.lockedAt !== null) === lock.locked) return;
      const status = periodStatus({
        startDate: iso(period.startDate),
        locked: period.lockedAt !== null,
        hasGrades: period.evaluations.length > 0,
      });
      if (status === 'UPCOMING' || status === 'EMPTY')
        throw new ConflictException({
          message:
            status === 'UPCOMING'
              ? `Le ${period.label} n’a pas encore commencé`
              : `Le ${period.label} ne contient aucune note`,
        });
      await tx.period.update({
        where: { id: periodId },
        data: {
          lockedAt: lock.locked ? new Date() : null,
          lockedById: lock.locked ? actor.userId : null,
          version: { increment: 1 },
        },
      });
      await audit(tx, {
        ...actor,
        action: lock.locked ? 'period.lock' : 'period.unlock',
        entity: 'period',
        entityId: periodId,
        entityLabel: `${period.label} ${year.label}`,
        newValue: lock.locked ? undefined : { reason: lock.reason },
      });
    });
  }

  /** Une écriture à la fois par école : évite deux années en cours ou une période modifiée pendant son verrouillage. */
  private async write(schoolId: string, work: (tx: Tx) => Promise<void>): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "School" WHERE id = ${schoolId}::uuid FOR UPDATE`;
      await work(tx);
    });
  }

  /** Toujours filtré par l'école active. */
  private async find(tx: Tx, schoolId: string, id: string) {
    const year = await tx.academicYear.findFirst({
      where: { id, schoolId, deletedAt: null },
      include: INCLUDE,
    });
    if (!year) throw new NotFoundException({ message: 'Année scolaire introuvable' });
    return year;
  }

  private async last(tx: Tx, schoolId: string) {
    const year = await tx.academicYear.findFirst({
      where: { schoolId, deletedAt: null },
      orderBy: { label: 'desc' },
      select: LAST_SELECT,
    });
    return year && lastInfo(year);
  }

  /**
   * Mode automatique : ouvre l'année qui manque. Première année de l'école, ou
   * année suivante une fois la dernière terminée et le mois d'ouverture atteint.
   */
  private async ensureCurrent(schoolId: string): Promise<void> {
    // Lecture simple d'abord : le verrou n'est pris que s'il y a vraiment une année à créer.
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: {
        yearMode: true,
        yearOpenDay: true,
        academicYears: {
          where: { deletedAt: null },
          orderBy: { label: 'desc' },
          take: 1,
          select: LAST_SELECT,
        },
      },
    });
    if (school?.yearMode !== 'AUTO') return;
    const due = (last: LastYear | null) => {
      if (!last) return true;
      return isOpeningDue(last, school.yearOpenDay);
    };
    const known = school.academicYears[0];
    if (!due(known ? lastInfo(known) : null)) return;

    await this.write(schoolId, async (tx) => {
      const last = await this.last(tx, schoolId);
      // Revérifié sous verrou : créée entre-temps par une autre requête ?
      if (due(last)) await this.insert(tx, { schoolId, userId: null }, last, 'year.auto_create');
    });
  }

  /** Un libellé et des périodes sans dates : assez pour les inscriptions. Devient l'année en cours. */
  private async insert(
    tx: Tx,
    actor: { schoolId: string; userId: string | null },
    last: LastYear | null,
    action: 'year.create' | 'year.auto_create',
  ): Promise<void> {
    const label = nextYearLabel(last);
    const periodType = last?.periodType ?? 'TRIMESTER';
    await tx.academicYear.updateMany({
      where: { schoolId: actor.schoolId, isCurrent: true },
      data: { isCurrent: false, version: { increment: 1 } },
    });
    const year = await tx.academicYear.create({
      data: { id: uuidv7(), schoolId: actor.schoolId, label, periodType, isCurrent: true },
    });
    const periods = Array.from({ length: PERIOD_COUNT[periodType] }, () => ({
      startDate: null,
      endDate: null,
    }));
    await this.savePeriods(tx, year.id, { periodType, periods });
    await audit(tx, {
      ...actor,
      action,
      entity: 'academicYear',
      entityId: year.id,
      entityLabel: label,
    });
  }

  /** Crée ou met à jour les périodes ; retire celle en trop (trimestres → semestres). */
  private async savePeriods(
    tx: Tx,
    yearId: string,
    input: Pick<AcademicYearInput, 'periodType' | 'periods'>,
  ): Promise<void> {
    for (const [i, p] of input.periods.entries()) {
      const index = i + 1;
      const data = {
        label: periodLabel(input.periodType, index),
        startDate: date(p.startDate),
        endDate: date(p.endDate),
      };
      await tx.period.upsert({
        where: { academicYearId_index: { academicYearId: yearId, index } },
        create: { id: uuidv7(), academicYearId: yearId, index, ...data },
        update: { ...data, deletedAt: null, version: { increment: 1 } },
      });
    }
    await tx.period.updateMany({
      where: { academicYearId: yearId, index: { gt: input.periods.length }, deletedAt: null },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
  }
}
