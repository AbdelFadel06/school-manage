import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import {
  classroomCreateSchema,
  classroomUpdateSchema,
  classSubjectsInputSchema,
  cycleSchema,
  levelFormulaInputSchema,
  programInputSchema,
  type ClassroomCreate,
  type ClassroomUpdate,
  type ClassSubjectsInput,
  type Curriculum,
  type Cycle,
  type LevelFormulaInput,
  type ProgramInput,
} from '@ecole/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CurrentUser, RequirePermissions } from '../auth/decorators.js';
import type { SessionUser } from '../auth/auth.types.js';
import { schoolOf } from '../access/roles.service.js';
import { CurriculumService } from './curriculum.service.js';

const uuid = new ParseUUIDPipe();
const cycle = new ZodValidationPipe(cycleSchema);
const actorOf = (user: SessionUser) => ({ schoolId: schoolOf(user), userId: user.id });

/** Paramétrage › Classes et matières, toujours dans l'école active. */
@RequirePermissions('classes.manage')
@Controller('curriculum')
export class CurriculumController {
  constructor(private readonly curriculum: CurriculumService) {}

  @Get()
  get(@CurrentUser() user: SessionUser): Promise<Curriculum> {
    return this.curriculum.get(schoolOf(user));
  }

  @Put('cycles/:cycle')
  @HttpCode(204)
  addCycle(@CurrentUser() user: SessionUser, @Param('cycle', cycle) value: Cycle): Promise<void> {
    return this.curriculum.addCycle(actorOf(user), value);
  }

  @Delete('cycles/:cycle')
  @HttpCode(204)
  removeCycle(
    @CurrentUser() user: SessionUser,
    @Param('cycle', cycle) value: Cycle,
  ): Promise<void> {
    return this.curriculum.removeCycle(actorOf(user), value);
  }

  @Put('programs')
  @HttpCode(204)
  saveProgram(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(programInputSchema)) body: ProgramInput,
  ): Promise<void> {
    return this.curriculum.saveProgram(actorOf(user), body);
  }

  @Put('levels/:id/formula')
  @HttpCode(204)
  saveFormula(
    @CurrentUser() user: SessionUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(levelFormulaInputSchema)) body: LevelFormulaInput,
  ): Promise<void> {
    return this.curriculum.saveFormula(actorOf(user), id, body);
  }

  /** Reprend les classes de l'année précédente dans l'année en cours. */
  @Post('classrooms/copy')
  @HttpCode(204)
  copyClassrooms(@CurrentUser() user: SessionUser): Promise<void> {
    return this.curriculum.copyClassrooms(actorOf(user));
  }

  @Post('classrooms')
  @HttpCode(204)
  createClassroom(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(classroomCreateSchema)) body: ClassroomCreate,
  ): Promise<void> {
    return this.curriculum.createClassroom(actorOf(user), body);
  }

  @Put('classrooms/:id')
  @HttpCode(204)
  updateClassroom(
    @CurrentUser() user: SessionUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(classroomUpdateSchema)) body: ClassroomUpdate,
  ): Promise<void> {
    return this.curriculum.updateClassroom(actorOf(user), id, body);
  }

  @Put('classrooms/:id/subjects')
  @HttpCode(204)
  saveClassSubjects(
    @CurrentUser() user: SessionUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(classSubjectsInputSchema)) body: ClassSubjectsInput,
  ): Promise<void> {
    return this.curriculum.saveClassSubjects(actorOf(user), id, body);
  }

  @Delete('classrooms/:id')
  @HttpCode(204)
  deleteClassroom(@CurrentUser() user: SessionUser, @Param('id', uuid) id: string): Promise<void> {
    return this.curriculum.deleteClassroom(actorOf(user), id);
  }
}
