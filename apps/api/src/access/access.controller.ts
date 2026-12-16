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
  roleInputSchema,
  staffCreateSchema,
  staffUpdateSchema,
  type CreatedAccount,
  type RoleInput,
  type SchoolRole,
  type StaffCreateInput,
  type StaffMember,
  type StaffUpdateInput,
} from '@ecole/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CurrentUser, RequirePermissions } from '../auth/decorators.js';
import type { SessionUser } from '../auth/auth.types.js';
import { RolesService, schoolContext } from './roles.service.js';
import { StaffService } from './staff.service.js';

const uuid = new ParseUUIDPipe();

@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  /** Lecture : nécessaire aussi pour attribuer un rôle à un compte. */
  @RequirePermissions('users.manage')
  @Get()
  list(@CurrentUser() user: SessionUser): Promise<SchoolRole[]> {
    return this.roles.list(schoolContext(user));
  }

  @RequirePermissions('roles.manage')
  @Post()
  @HttpCode(204)
  create(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(roleInputSchema)) body: RoleInput,
  ): Promise<void> {
    return this.roles.create(schoolContext(user), body);
  }

  @RequirePermissions('roles.manage')
  @Patch(':id')
  @HttpCode(204)
  update(
    @CurrentUser() user: SessionUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(roleInputSchema)) body: RoleInput,
  ): Promise<void> {
    return this.roles.update(schoolContext(user), id, body);
  }

  @RequirePermissions('roles.manage')
  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: SessionUser, @Param('id', uuid) id: string): Promise<void> {
    return this.roles.remove(schoolContext(user), id);
  }
}

@RequirePermissions('users.manage')
@Controller('staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list(@CurrentUser() user: SessionUser): Promise<StaffMember[]> {
    return this.staff.list(user);
  }

  @Post()
  create(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(staffCreateSchema)) body: StaffCreateInput,
  ): Promise<CreatedAccount> {
    return this.staff.create(user, body);
  }

  @Patch(':id')
  @HttpCode(204)
  update(
    @CurrentUser() user: SessionUser,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(staffUpdateSchema)) body: StaffUpdateInput,
  ): Promise<void> {
    return this.staff.update(user, id, body);
  }

  @Post(':id/reset-password')
  resetPassword(
    @CurrentUser() user: SessionUser,
    @Param('id', uuid) id: string,
  ): Promise<CreatedAccount> {
    return this.staff.resetPassword(user, id);
  }
}
