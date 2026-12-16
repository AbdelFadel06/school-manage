import { Module } from '@nestjs/common';
import { RolesController, StaffController } from './access.controller.js';
import { PlatformController } from './platform.controller.js';
import { PlatformService } from './platform.service.js';
import { RolesService } from './roles.service.js';
import { StaffService } from './staff.service.js';
import { PlatformAuditController, SchoolAuditController } from '../audit/audit-log.controller.js';

/** Accès : console plateforme, rôles de l'école, comptes du personnel, journaux d'audit. */
@Module({
  controllers: [
    PlatformController,
    RolesController,
    StaffController,
    SchoolAuditController,
    PlatformAuditController,
  ],
  providers: [PlatformService, RolesService, StaffService],
})
export class AccessModule {}
