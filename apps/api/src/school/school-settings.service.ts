import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import {
  DEFAULT_MENTION_THRESHOLDS,
  LOGO_MAX_BYTES,
  mentionThresholdSchema,
  type GradingSettingsInput,
  type LogoUploadInput,
  type SchoolProfileInput,
  type SchoolSettings,
} from '@ecole/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { audit } from '../audit/audit.js';

const thresholdsSchema = z.array(mentionThresholdSchema);

/** Personne qui agit, dans son école active. */
export interface SchoolActor {
  schoolId: string;
  userId: string;
}

const SETTINGS_SELECT = {
  id: true,
  name: true,
  matriculePrefix: true,
  address: true,
  phone: true,
  email: true,
  logoUpdatedAt: true,
  gradeFormula: true,
  mentionThresholds: true,
} as const;

/** Signature des formats acceptés (on ne se fie pas au type annoncé). */
function detectImage(bytes: Buffer): 'image/png' | 'image/jpeg' | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  return null;
}

@Injectable()
export class SchoolSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(schoolId: string): Promise<SchoolSettings> {
    const school = await this.prisma.school.findFirst({
      where: { id: schoolId, deletedAt: null },
      select: SETTINGS_SELECT,
    });
    if (!school) throw new NotFoundException({ message: 'École introuvable' });
    const thresholds = thresholdsSchema.safeParse(school.mentionThresholds);
    return {
      id: school.id,
      name: school.name,
      matriculePrefix: school.matriculePrefix,
      address: school.address,
      phone: school.phone,
      email: school.email,
      // Adresse versionnée : le navigateur garde le logo en cache tant qu'il ne change pas.
      logoUrl: school.logoUpdatedAt ? `/api/school/logo?v=${school.logoUpdatedAt.getTime()}` : null,
      gradeFormula: school.gradeFormula,
      mentionThresholds: thresholds.success ? thresholds.data : [...DEFAULT_MENTION_THRESHOLDS],
    };
  }

  async updateProfile(actor: SchoolActor, input: SchoolProfileInput): Promise<SchoolSettings> {
    const before = await this.get(actor.schoolId);
    await this.prisma.$transaction(async (tx) => {
      await tx.school.update({
        where: { id: actor.schoolId },
        data: { ...input, version: { increment: 1 } },
      });
      await audit(tx, {
        schoolId: actor.schoolId,
        userId: actor.userId,
        action: 'school.profile_update',
        entity: 'school',
        entityId: actor.schoolId,
        entityLabel: input.name,
        oldValue: {
          name: before.name,
          address: before.address,
          phone: before.phone,
          email: before.email,
        },
        newValue: input,
      });
    });
    return this.get(actor.schoolId);
  }

  async updateGrading(actor: SchoolActor, input: GradingSettingsInput): Promise<SchoolSettings> {
    const before = await this.get(actor.schoolId);
    await this.prisma.$transaction(async (tx) => {
      await tx.school.update({
        where: { id: actor.schoolId },
        data: {
          gradeFormula: input.gradeFormula,
          mentionThresholds: input.mentionThresholds,
          version: { increment: 1 },
        },
      });
      await audit(tx, {
        schoolId: actor.schoolId,
        userId: actor.userId,
        action: 'school.grading_update',
        entity: 'school',
        entityId: actor.schoolId,
        entityLabel: before.name,
        oldValue: {
          gradeFormula: before.gradeFormula,
          mentionThresholds: before.mentionThresholds,
        },
        newValue: input,
      });
    });
    return this.get(actor.schoolId);
  }

  async setLogo(actor: SchoolActor, input: LogoUploadInput): Promise<SchoolSettings> {
    const bytes = Buffer.from(input.dataUrl.slice(input.dataUrl.indexOf(',') + 1), 'base64');
    const mime = detectImage(bytes);
    if (!mime) throw new BadRequestException({ message: 'Image PNG ou JPEG attendue' });
    if (bytes.length > LOGO_MAX_BYTES)
      throw new BadRequestException({ message: 'Image trop lourde (150 Ko maximum)' });

    await this.prisma.$transaction(async (tx) => {
      const school = await tx.school.update({
        where: { id: actor.schoolId },
        data: { logo: bytes, logoMime: mime, logoUpdatedAt: new Date(), version: { increment: 1 } },
        select: { name: true },
      });
      await audit(tx, {
        schoolId: actor.schoolId,
        userId: actor.userId,
        action: 'school.logo_update',
        entity: 'school',
        entityId: actor.schoolId,
        entityLabel: school.name,
        newValue: { size: bytes.length, type: mime },
      });
    });
    return this.get(actor.schoolId);
  }

  async removeLogo(actor: SchoolActor): Promise<SchoolSettings> {
    await this.prisma.$transaction(async (tx) => {
      const school = await tx.school.update({
        where: { id: actor.schoolId },
        data: { logo: null, logoMime: null, logoUpdatedAt: null, version: { increment: 1 } },
        select: { name: true },
      });
      await audit(tx, {
        schoolId: actor.schoolId,
        userId: actor.userId,
        action: 'school.logo_delete',
        entity: 'school',
        entityId: actor.schoolId,
        entityLabel: school.name,
      });
    });
    return this.get(actor.schoolId);
  }

  async logo(schoolId: string): Promise<{ bytes: Uint8Array; mime: string }> {
    const school = await this.prisma.school.findFirst({
      where: { id: schoolId, deletedAt: null },
      select: { logo: true, logoMime: true },
    });
    if (!school?.logo || !school.logoMime) throw new NotFoundException({ message: 'Aucun logo' });
    return { bytes: school.logo, mime: school.logoMime };
  }
}
