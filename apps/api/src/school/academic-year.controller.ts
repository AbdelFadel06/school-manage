import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import {
  academicYearInputSchema,
  periodUnlockSchema,
  yearModeInputSchema,
  type AcademicYears,
  type AcademicYearInput,
  type PeriodUnlockInput,
  type YearModeInput,
} from '@ecole/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CurrentUser, RequirePermissions } from '../auth/decorators.js';
import type { SessionUser } from '../auth/auth.types.js';
import { schoolOf } from '../access/roles.service.js';
import { AcademicYearService } from './academic-year.service.js';

const uuid = new ParseUUIDPipe();
const actorOf = (user: SessionUser) => ({ schoolId: schoolOf(user), userId: user.id });

/** Paramétrage › Année scolaire, toujours dans l'école active. */
@RequirePermissions('year.manage')
@Controller('academic-years')
export class AcademicYearController {
  constructor(private readonly years: AcademicYearService) {}

  @Get()
  list(@CurrentUser() user: SessionUser): Promise<AcademicYears> {
    return this.years.list(schoolOf(user));
  }

  @Post()
  @HttpCode(204)
  create(@CurrentUser() user: SessionUser): Promise<void> {
    return this.years.create(actorOf(user));
  }

  /** Avant « :id » : sinon « mode » serait pris pour un identifiant. */
  @Put('mode')
  @HttpCode(204)
  setMode(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(yearModeInputSchema)) body: YearModeInput,
  ): Promise<void> {
    return this.years.setMode(actorOf(user), body);
  }

  @Put(':id')
  @HttpCode(204)
  update(
    @CurrentUser() user: SessionUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(academicYearInputSchema)) body: AcademicYearInput,
  ): Promise<void> {
    return this.years.update(actorOf(user), id, body);
  }

  @Post(':id/periods/:periodId/lock')
  @HttpCode(204)
  lock(
    @CurrentUser() user: SessionUser,
    @Param('id', uuid) id: string,
    @Param('periodId', uuid) periodId: string,
  ): Promise<void> {
    return this.years.setLocked(actorOf(user), id, periodId, { locked: true });
  }

  @Post(':id/periods/:periodId/unlock')
  @HttpCode(204)
  unlock(
    @CurrentUser() user: SessionUser,
    @Param('id', uuid) id: string,
    @Param('periodId', uuid) periodId: string,
    @Body(new ZodValidationPipe(periodUnlockSchema)) body: PeriodUnlockInput,
  ): Promise<void> {
    return this.years.setLocked(actorOf(user), id, periodId, { locked: false, ...body });
  }
}
