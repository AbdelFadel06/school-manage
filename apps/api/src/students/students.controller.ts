import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  pushRequestSchema,
  type PushRequest,
  type PushResult,
  type ReenrollmentData,
  type StudentDetail,
  type StudentList,
} from '@ecole/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CurrentUser, RequirePermissions } from '../auth/decorators.js';
import type { SessionUser } from '../auth/auth.types.js';
import { schoolOf } from '../access/roles.service.js';
import { StudentsService } from './students.service.js';

@Controller()
export class StudentsController {
  constructor(private readonly students: StudentsService) {}

  @RequirePermissions('students.view')
  @Get('students')
  list(@CurrentUser() user: SessionUser): Promise<StudentList> {
    return this.students.list(schoolOf(user));
  }

  /** Élèves de l'an dernier à réinscrire (déclaré avant `students/:id`). */
  @RequirePermissions('students.view', 'students.edit')
  @Get('students/reenrollment')
  reenrollment(@CurrentUser() user: SessionUser): Promise<ReenrollmentData> {
    return this.students.reenrollment(schoolOf(user));
  }

  @RequirePermissions('students.view')
  @Get('students/:id')
  detail(
    @CurrentUser() user: SessionUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<StudentDetail> {
    return this.students.detail(user, id);
  }

  /** File des modifications faites sur le téléphone (hors ligne ou non). Droits vérifiés par modification. */
  @RequirePermissions('students.edit')
  @Post('sync/push')
  @HttpCode(200)
  async push(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(pushRequestSchema)) body: PushRequest,
  ): Promise<{ results: PushResult[] }> {
    return { results: await this.students.push(user, body) };
  }
}
