import { Module } from '@nestjs/common';
import { AcademicYearController } from './academic-year.controller.js';
import { AcademicYearService } from './academic-year.service.js';
import { CurriculumController } from './curriculum.controller.js';
import { CurriculumService } from './curriculum.service.js';
import { SchoolSettingsController } from './school-settings.controller.js';
import { SchoolSettingsService } from './school-settings.service.js';

@Module({
  controllers: [SchoolSettingsController, AcademicYearController, CurriculumController],
  providers: [SchoolSettingsService, AcademicYearService, CurriculumService],
  exports: [AcademicYearService],
})
export class SchoolModule {}
