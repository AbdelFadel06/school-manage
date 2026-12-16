import { Body, Controller, Delete, Get, Header, Patch, Put, StreamableFile } from '@nestjs/common';
import {
  gradingSettingsInputSchema,
  logoUploadSchema,
  schoolProfileInputSchema,
  type GradingSettingsInput,
  type LogoUploadInput,
  type SchoolProfileInput,
  type SchoolSettings,
} from '@ecole/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CurrentUser, RequirePermissions } from '../auth/decorators.js';
import type { SessionUser } from '../auth/auth.types.js';
import { SchoolSettingsService, type SchoolActor } from './school-settings.service.js';

/** École active de la session (le garde a déjà vérifié qu'elle existe pour ces routes). */
function actorOf(user: SessionUser): SchoolActor {
  if (!user.school) throw new Error('École active manquante');
  return { schoolId: user.school.id, userId: user.id };
}

/** Paramétrage › Établissement : toujours l'école active, jamais un identifiant reçu du client. */
@Controller('school')
export class SchoolSettingsController {
  constructor(private readonly settings: SchoolSettingsService) {}

  @RequirePermissions('school.manage')
  @Get('settings')
  get(@CurrentUser() user: SessionUser): Promise<SchoolSettings> {
    return this.settings.get(actorOf(user).schoolId);
  }

  @RequirePermissions('school.manage')
  @Patch('profile')
  updateProfile(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(schoolProfileInputSchema)) body: SchoolProfileInput,
  ): Promise<SchoolSettings> {
    return this.settings.updateProfile(actorOf(user), body);
  }

  @RequirePermissions('school.manage')
  @Patch('grading')
  updateGrading(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(gradingSettingsInputSchema)) body: GradingSettingsInput,
  ): Promise<SchoolSettings> {
    return this.settings.updateGrading(actorOf(user), body);
  }

  @RequirePermissions('school.manage')
  @Put('logo')
  setLogo(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(logoUploadSchema)) body: LogoUploadInput,
  ): Promise<SchoolSettings> {
    return this.settings.setLogo(actorOf(user), body);
  }

  @RequirePermissions('school.manage')
  @Delete('logo')
  removeLogo(@CurrentUser() user: SessionUser): Promise<SchoolSettings> {
    return this.settings.removeLogo(actorOf(user));
  }

  /** Logo de l'école, pour tout membre (en-têtes, reçus, bulletins). Adresse versionnée → cache long. */
  @RequirePermissions()
  @Get('logo')
  @Header('Cache-Control', 'private, max-age=31536000, immutable')
  async logo(@CurrentUser() user: SessionUser): Promise<StreamableFile> {
    const { bytes, mime } = await this.settings.logo(actorOf(user).schoolId);
    return new StreamableFile(bytes, { type: mime });
  }
}
