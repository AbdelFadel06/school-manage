import { Controller, Get } from '@nestjs/common';
import { hasAnyPermission, todayIsoDate, type DashboardSummary } from '@ecole/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { CurrentUser, RequirePermissions } from '../auth/decorators.js';
import type { SessionUser } from '../auth/auth.types.js';
import { AcademicYearService } from '../school/academic-year.service.js';
import { schoolOf } from '../access/roles.service.js';

/** Chaque chiffre n'est calculé que si le rôle y donne droit (sinon null). */
@RequirePermissions()
@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly years: AcademicYearService,
  ) {}

  @Get('summary')
  async summary(@CurrentUser() user: SessionUser): Promise<DashboardSummary> {
    const schoolId = schoolOf(user);
    const can = (...p: Parameters<typeof hasAnyPermission>[1]) =>
      hasAnyPermission(user.permissions, p);
    const yearId = await this.years.currentId(schoolId);

    const [studentCount, collected, absencesToday, setup] = await Promise.all([
      yearId
        ? this.prisma.enrollment.count({
            where: { academicYearId: yearId, status: 'ACTIVE', deletedAt: null },
          })
        : Promise.resolve(0),
      can('dashboard.finance')
        ? yearId
          ? this.prisma.payment
              .aggregate({
                where: { schoolId, academicYearId: yearId, status: 'CONFIRMED', deletedAt: null },
                _sum: { amount: true },
              })
              .then((r) => r._sum.amount ?? 0)
          : Promise.resolve(0)
        : Promise.resolve(null),
      can('dashboard.pedagogy', 'attendance.view')
        ? this.prisma.attendanceRecord.count({
            where: {
              date: new Date(`${todayIsoDate()}T00:00:00Z`),
              status: 'ABSENT',
              deletedAt: null,
              classroom: { academicYear: { schoolId } },
            },
          })
        : Promise.resolve(null),
      can('school.manage') ? this.setupProgress(schoolId, yearId) : Promise.resolve(null),
    ]);

    return {
      studentCount,
      collectedTotal: collected,
      outstandingTotal: null,
      absencesToday,
      setup,
    };
  }

  private async setupProgress(
    schoolId: string,
    yearId: string | null,
  ): Promise<NonNullable<DashboardSummary['setup']>> {
    const [school, classCount, staffCount, datedYears] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({
        where: { id: schoolId },
        select: { address: true, phone: true },
      }),
      yearId
        ? this.prisma.classroom.count({ where: { academicYearId: yearId, deletedAt: null } })
        : Promise.resolve(0),
      this.prisma.membership.count({ where: { schoolId, deletedAt: null } }),
      yearId
        ? this.prisma.academicYear.count({
            where: { id: yearId, startDate: { not: null }, endDate: { not: null } },
          })
        : Promise.resolve(0),
    ]);
    return {
      schoolInfo: Boolean(school.address || school.phone),
      academicYear: datedYears > 0,
      classes: classCount > 0,
      users: staffCount > 1,
    };
  }
}
