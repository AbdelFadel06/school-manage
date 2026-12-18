import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { idSchema, type GradeOptions, type GradeProgress, type GradeSheet } from '@ecole/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CurrentUser, RequirePermissions } from '../auth/decorators.js';
import type { SessionUser } from '../auth/auth.types.js';
import { GradesService } from './grades.service.js';

const sheetQuerySchema = z.object({
  classroomId: idSchema,
  subjectId: idSchema,
  periodId: idSchema,
});
type SheetQuery = z.infer<typeof sheetQuerySchema>;
const progressQuerySchema = z.object({ periodId: idSchema.optional() });
type ProgressQuery = z.infer<typeof progressQuerySchema>;

/** Notes : lecture. Les écritures passent par la file de synchronisation (`POST /sync/push`). */
@Controller('grades')
export class GradesController {
  constructor(private readonly grades: GradesService) {}

  /** Classes et matières visibles ; le détail des droits est vérifié par matière. */
  @RequirePermissions('grades.view.assigned')
  @Get('options')
  options(@CurrentUser() user: SessionUser): Promise<GradeOptions> {
    return this.grades.options(user);
  }

  /** Matières incomplètes (alertes) : selon le rôle, filtré côté serveur. */
  @RequirePermissions('grades.view.assigned')
  @Get('progress')
  progress(
    @CurrentUser() user: SessionUser,
    @Query(new ZodValidationPipe(progressQuerySchema)) query: ProgressQuery,
  ): Promise<GradeProgress> {
    return this.grades.progress(user, query.periodId);
  }

  @RequirePermissions('grades.view.assigned')
  @Get('sheet')
  sheet(
    @CurrentUser() user: SessionUser,
    @Query(new ZodValidationPipe(sheetQuerySchema)) query: SheetQuery,
  ): Promise<GradeSheet> {
    return this.grades.sheet(user, query);
  }
}
