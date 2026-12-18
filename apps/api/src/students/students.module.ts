import { Module } from '@nestjs/common';
import { GradesModule } from '../grades/grades.module.js';
import { SchoolModule } from '../school/school.module.js';
import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';

@Module({
  imports: [SchoolModule, GradesModule],
  controllers: [StudentsController],
  providers: [StudentsService],
})
export class StudentsModule {}
