import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  membershipActiveSchema,
  roleInputSchema,
  type RoleInput,
  type SchoolRole,
  platformAdminAddSchema,
  platformSchoolCreateSchema,
  platformSchoolUpdateSchema,
  platformSuspendSchema,
  type CreatedAccount,
  type MembershipActiveInput,
  type PlatformAdminAddInput,
  type PlatformSchool,
  type PlatformSchoolCreateInput,
  type PlatformSchoolDetail,
  type PlatformSchoolUpdateInput,
  type PlatformSuspendInput,
} from '@ecole/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CurrentUser, PlatformAdmin } from '../auth/decorators.js';
import type { SessionUser } from '../auth/auth.types.js';
import { PlatformService } from './platform.service.js';
import { platformContext, RolesService } from './roles.service.js';

const uuid = new ParseUUIDPipe();

/** Console de la plateforme : réservée aux gestionnaires (isPlatformAdmin). */
@PlatformAdmin()
@Controller('platform')
export class PlatformController {
  constructor(
    private readonly platform: PlatformService,
    private readonly roles: RolesService,
  ) {}

  // ── Rôles d'une école (aide au paramétrage), tracés « plateforme » dans le journal de l'école ──

  @Get('schools/:id/roles')
  listRoles(
    @CurrentUser() actor: SessionUser,
    @Param('id', uuid) id: string,
  ): Promise<SchoolRole[]> {
    return this.roles.list(platformContext(actor, id));
  }

  @Post('schools/:id/roles')
  @HttpCode(204)
  createRole(
    @CurrentUser() actor: SessionUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(roleInputSchema)) body: RoleInput,
  ): Promise<void> {
    return this.roles.create(platformContext(actor, id), body);
  }

  @Patch('schools/:id/roles/:roleId')
  @HttpCode(204)
  updateRole(
    @CurrentUser() actor: SessionUser,
    @Param('id', uuid) id: string,
    @Param('roleId', uuid) roleId: string,
    @Body(new ZodValidationPipe(roleInputSchema)) body: RoleInput,
  ): Promise<void> {
    return this.roles.update(platformContext(actor, id), roleId, body);
  }

  @Delete('schools/:id/roles/:roleId')
  @HttpCode(204)
  deleteRole(
    @CurrentUser() actor: SessionUser,
    @Param('id', uuid) id: string,
    @Param('roleId', uuid) roleId: string,
  ): Promise<void> {
    return this.roles.remove(platformContext(actor, id), roleId);
  }

  @Get('schools')
  list(): Promise<PlatformSchool[]> {
    return this.platform.list();
  }

  @Post('schools')
  create(
    @CurrentUser() actor: SessionUser,
    @Body(new ZodValidationPipe(platformSchoolCreateSchema)) body: PlatformSchoolCreateInput,
  ): Promise<CreatedAccount> {
    return this.platform.create(actor, body);
  }

  @Get('schools/:id')
  detail(@Param('id', uuid) id: string): Promise<PlatformSchoolDetail> {
    return this.platform.detail(id);
  }

  @Patch('schools/:id')
  @HttpCode(204)
  update(
    @CurrentUser() actor: SessionUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(platformSchoolUpdateSchema)) body: PlatformSchoolUpdateInput,
  ): Promise<void> {
    return this.platform.update(actor, id, body);
  }

  @Post('schools/:id/suspend')
  @HttpCode(204)
  suspend(
    @CurrentUser() actor: SessionUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(platformSuspendSchema)) body: PlatformSuspendInput,
  ): Promise<void> {
    return this.platform.suspend(actor, id, body);
  }

  @Post('schools/:id/reactivate')
  @HttpCode(204)
  reactivate(@CurrentUser() actor: SessionUser, @Param('id', uuid) id: string): Promise<void> {
    return this.platform.reactivate(actor, id);
  }

  @Post('schools/:id/managers')
  addManager(
    @CurrentUser() actor: SessionUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(platformAdminAddSchema)) body: PlatformAdminAddInput,
  ): Promise<CreatedAccount> {
    return this.platform.addManager(actor, id, body);
  }

  @Patch('memberships/:id')
  @HttpCode(204)
  setManagerActive(
    @CurrentUser() actor: SessionUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(membershipActiveSchema)) body: MembershipActiveInput,
  ): Promise<void> {
    return this.platform.setManagerActive(actor, id, body);
  }

  @Post('memberships/:id/reset-password')
  resetManagerPassword(
    @CurrentUser() actor: SessionUser,
    @Param('id', uuid) id: string,
  ): Promise<CreatedAccount> {
    return this.platform.resetManagerPassword(actor, id);
  }
}
