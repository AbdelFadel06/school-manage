import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  changePasswordSchema,
  loginSchema,
  selectSchoolSchema,
  type AuthUser,
  type ChangePasswordInput,
  type LoginInput,
  type SelectSchoolInput,
} from '@ecole/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AuthService } from './auth.service.js';
import type { SessionUser } from './auth.types.js';
import { AllowTemporaryPassword, CurrentUser, Public } from './decorators.js';
import { clearSessionCookie, setSessionCookie } from './session-cookie.js';

/** Ce que voit le front : sans l'identifiant interne du rattachement. */
const toAuthUser = ({ membershipId: _ignored, ...user }: SessionUser): AuthUser => user;

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthUser> {
    const { user, token } = await this.auth.login(body);
    setSessionCookie(res, token);
    return toAuthUser(user);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    clearSessionCookie(res);
  }

  @AllowTemporaryPassword()
  @Get('me')
  me(@CurrentUser() user: SessionUser): AuthUser {
    return toAuthUser(user);
  }

  @Post('select-school')
  @HttpCode(200)
  async selectSchool(
    @CurrentUser() current: SessionUser,
    @Body(new ZodValidationPipe(selectSchoolSchema)) body: SelectSchoolInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthUser> {
    const { user, token } = await this.auth.selectSchool(current.id, body.schoolId);
    setSessionCookie(res, token);
    return toAuthUser(user);
  }

  @AllowTemporaryPassword()
  @Post('change-password')
  @HttpCode(200)
  async changePassword(
    @CurrentUser() current: SessionUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: ChangePasswordInput,
  ): Promise<AuthUser> {
    await this.auth.changePassword(current, body);
    const user = await this.auth.loadSessionUser(current.id, current.school?.id ?? null);
    return toAuthUser(user ?? current);
  }
}
