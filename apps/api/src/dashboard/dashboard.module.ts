import { Module } from '@nestjs/common';
import { SchoolModule } from '../school/school.module.js';
import { DashboardController } from './dashboard.controller.js';

@Module({ imports: [SchoolModule], controllers: [DashboardController] })
export class DashboardModule {}
